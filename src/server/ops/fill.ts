import { draftFor, hasValue, normalise, rankCandidates, type ActionSpec, type Candidate, type Draft, type FieldSpec, type FillLine, type FillRequest, type GenuiConfig, type JsonObject, type JsonValue } from "../../core";
import { isRequired } from "../../core/fields";
import type { Bindings, Ctx, Writer, WriterInput } from "../bindings";
import { failureLog, WriterAuthError, type FailureLog } from "../errors";
import { ANSWER_MS, clockOf, createMemo, WRITER_MS, type Memo } from "../memo";
import { channel, ndjsonResponse } from "../ndjson";

const QUERIES_PER_FIELD = 10;
type Run = { request: FillRequest; spec: ActionSpec; ctx: Ctx; push: (line: FillLine) => void; filled: JsonObject; picks: Set<string>; choice?: NonNullable<Draft["choice"]> };

const valuesIn = (fields: JsonObject): JsonObject => Object.fromEntries(Object.entries(fields).filter(([, value]) => hasValue(value)));
const since = (start: number) => Math.round(performance.now() - start);
const fieldsOf = (spec: ActionSpec, kind: FieldSpec["kind"]) => Object.entries(spec.fields).filter(([, field]) => field.kind === kind);

export function localeOf(request: Request): string {
  const tag = request.headers.get("Accept-Language")?.split(",")[0]?.split(";")[0]?.trim();
  try {
    return (tag ? Intl.getCanonicalLocales(tag)[0] : undefined) ?? "en-US";
  } catch {
    return "en-US";
  }
}

function parseStep(steps: Steps, run: Run): void {
  const start = performance.now();
  const parsedNames = new Set(fieldsOf(run.spec, "parsed").map(([name]) => name));
  const ctx = { now: run.ctx.now, timeZone: run.request.timeZone, locale: localeOf(run.ctx.request) };
  let fields: JsonObject = {};
  try {
    const all = run.spec.parse?.(run.request.text, ctx) ?? {};
    fields = Object.fromEntries(Object.entries(all).filter(([name]) => parsedNames.has(name)));
  } catch (error) {
    steps.log(`the parse function for ${run.request.action}`, error);
    return;
  }
  try {
    const draft = draftFor(run.spec, run.request.text, ctx);
    if (draft) {
      const available = (name: string) => parsedNames.has(name) && !hasValue(fields[name]);
      const choice = draft.choice;
      if (choice && available(choice.field)) {
        const options = Object.entries(choice.options).filter(([, patch]) =>
          hasValue(patch[choice.field]) && Object.keys(patch).every((name) => available(name) && hasValue(patch[name])));
        if (options.length) run.choice = { field: choice.field, options: Object.fromEntries(options) };
      }
      fields = { ...draft.fields, ...fields };
    }
  } catch (error) {
    steps.log(`the draft function for ${run.request.action}`, error);
  }
  Object.assign(run.filled, valuesIn(fields));
  run.push({ step: "parse", fields, ms: since(start) });
}

function queriesFrom(names: Record<string, string[]>, spec: ActionSpec): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const [field, list] of Object.entries(names)) {
    const fieldSpec = spec.fields[field];
    if (fieldSpec?.kind !== "entity" || !Array.isArray(list)) continue;
    const kept = new Map<string, string>();
    for (const query of list) {
      if (typeof query === "string" && query.trim() !== "" && !kept.has(normalise(query))) kept.set(normalise(query), query.trim());
    }
    if (kept.size > 0) out[field] = [...kept.values()].slice(0, fieldSpec.many ? QUERIES_PER_FIELD : 1);
  }
  return out;
}

type Steps = {
  bindings: Bindings;
  lookups: Memo<Candidate[]>;
  entities: Memo<Record<string, string[]> | null>;
  texts: Memo<Record<string, string> | null>;
  writer: { current: Writer | undefined };
  log: FailureLog;
};

async function write<V>(steps: Steps, run: Run, memo: Memo<V | null>, key: JsonValue[], call: () => Promise<V | null>): Promise<V | null> {
  try {
    return await memo(key, run.ctx.signal, call);
  } catch (error) {
    if (run.ctx.signal.aborted) return null;
    if (error instanceof WriterAuthError && steps.writer.current) {
      steps.writer.current = undefined;
      console.error("genui-kit: the writer's credential was refused, so fills go on without it");
    } else steps.log("the writer", error);
    return null;
  }
}

const writerInput = (run: Run, kind: FieldSpec["kind"]): WriterInput => ({
  text: run.request.text,
  action: { id: run.request.action, label: run.spec.label },
  fields: fieldsOf(run.spec, kind).map(([name, field]) => ({ name, label: field.label })),
});

function lookupLine(run: Run, field: string, query: string, found: Candidate[], ms: number): FillLine {
  const [only] = found;
  if (found.length === 1 && only) {
    const others = run.filled[field];
    run.filled[field] = run.spec.fields[field]?.many ? [...(Array.isArray(others) ? others : []), only] : only;
    return { step: "lookup", field, query, value: only, ms };
  }
  if (found.length > 1) {
    run.picks.add(field);
    return { step: "lookup", field, query, candidates: rankCandidates(found, query, run.request.text), ms };
  }
  return { step: "lookup", field, query, miss: true, ms };
}

async function lookupStep(steps: Steps, run: Run, field: string, query: string): Promise<void> {
  const name = run.spec.fields[field]?.lookup;
  const lookup = name === undefined ? undefined : steps.bindings.lookup?.[name];
  if (name === undefined || !lookup) return;
  const start = performance.now();
  let found: Candidate[];
  try {
    found = await steps.lookups([run.ctx.org, run.ctx.user, "lookup", name, query], run.ctx.signal, () => lookup(query, run.ctx));
  } catch (error) {
    if (!run.ctx.signal.aborted) steps.log(`the lookup binding for ${name}`, error);
    return;
  }
  if (!run.ctx.signal.aborted) run.push(lookupLine(run, field, query, found, since(start)));
}

async function entitiesStep(steps: Steps, run: Run): Promise<void> {
  const writer = steps.writer.current;
  if (!writer || fieldsOf(run.spec, "entity").length === 0) return;
  const start = performance.now();
  const key = [run.ctx.org, run.ctx.user, "entities", run.request.action, run.request.text];
  const names = await write(steps, run, steps.entities, key, () => writer.entities(writerInput(run, "entity"), run.ctx));
  if (!names || run.ctx.signal.aborted) return;
  const queries = queriesFrom(names, run.spec);
  run.push({ step: "entities", queries, ms: since(start) });
  await Promise.all(Object.entries(queries).flatMap(([field, list]) => list.map((query) => lookupStep(steps, run, field, query))));
}

async function textsStep(steps: Steps, run: Run): Promise<void> {
  const writer = steps.writer.current;
  if (!writer) return;
  const input = writerInput(run, "text");
  const names = new Set(input.fields.map(({ name }) => name));
  const { choice } = run;
  if (choice) {
    const { field, options } = choice;
    const now = run.ctx.now.toISOString().slice(0, 16) + "Z";
    input.choice = { field, options: Object.keys(options), now, timeZone: run.ctx.timeZone };
    input.fields.push({ name: field, label: run.spec.fields[field]?.label ?? field });
  }
  if (!input.fields.length) return;
  const start = performance.now();
  const key = [run.ctx.org, run.ctx.user, "texts", run.request.action, run.request.text, input.choice ?? null];
  const texts = await write(steps, run, steps.texts, key, () => writer.texts(input, run.ctx));
  if (!texts || run.ctx.signal.aborted) return;
  const fields: JsonObject = Object.fromEntries(Object.entries(texts).filter(([name, value]) => names.has(name) && typeof value === "string" && hasValue(value)));
  const selected = choice && texts[choice.field];
  if (choice && selected && Object.hasOwn(choice.options, selected)) Object.assign(fields, choice.options[selected]);
  Object.assign(run.filled, valuesIn(fields));
  run.push({ step: "texts", fields, ms: since(start) });
}

function endLine(run: Run): FillLine {
  const picks = Object.keys(run.spec.fields).filter((name) => run.picks.has(name));
  const required = Object.entries(run.spec.fields).filter(([, field]) => isRequired(field, run.filled)).map(([name]) => name);
  const missing = required.filter((name) => !Object.hasOwn(run.filled, name) && !run.picks.has(name));
  return { step: "end", complete: missing.length === 0 && picks.length === 0, missing, picks };
}

export function createFill(config: GenuiConfig, bindings: Bindings) {
  const steps: Steps = {
    bindings,
    lookups: createMemo(500, ANSWER_MS, clockOf(bindings)),
    entities: createMemo(500, WRITER_MS, clockOf(bindings)),
    texts: createMemo(500, WRITER_MS, clockOf(bindings)),
    writer: { current: bindings.write },
    log: failureLog(),
  };
  return (request: FillRequest, outer: Ctx): Response => {
    const lines = channel<FillLine>();
    const cancel = new AbortController();
    const ctx: Ctx = { ...outer, signal: AbortSignal.any([outer.signal, cancel.signal]) };
    const spec = config.actions[request.action];
    if (spec && !ctx.signal.aborted) {
      ctx.signal.addEventListener("abort", lines.close, { once: true });
      const run: Run = { request, spec, ctx, push: (line) => { lines.push(line); }, filled: {}, picks: new Set() };
      parseStep(steps, run);
      void Promise.all([textsStep(steps, run), entitiesStep(steps, run)])
        .then(() => {
          if (!ctx.signal.aborted) run.push(endLine(run));
        })
        .finally(() => {
          ctx.signal.removeEventListener("abort", lines.close);
          lines.close();
        });
    } else lines.close();
    return ndjsonResponse(lines.drain(), () => { cancel.abort(); });
  };
}
