import * as z from "zod";
import { canonicalJson, isJsonObject, normalise, readNdjson, words, type ActionSpec, type Candidate, type Card, type Fill, type GenuiConfig, type JsonValue } from "../core";
import { applyLine, newCard } from "../core/composer/card";
import { createHandler, jsonValue, WriterAuthError, type Bindings, type Writer } from "../server";
import { candidate, timeZone } from "../server/schemas";
import { CannotRun, importOr, messageOf, readJson } from "./load";
import { fieldLines, passRate, type FieldResult } from "./print";

type FillCase = z.infer<typeof fillCases>[number] & { spec: ActionSpec };
type Failure = { failed: boolean; error: unknown };

const ORIGIN = "http://localhost";
const WRITER_TIMEOUT_MS = 30_000;
const fillCases = z.array(
  z.strictObject({
    text: z.string().trim().min(1),
    action: z.string(),
    expect: z.record(z.string(), jsonValue).refine((values) => Object.keys(values).length > 0, "Expect at least one field."),
    now: z.iso.datetime({ offset: true }).optional(),
    timeZone: timeZone.default("UTC"),
    picks: z.record(z.string(), z.array(z.string().min(1)).min(2)).default({}),
    candidates: z.record(z.string(), z.array(candidate)).default({}),
  }),
).min(1);

export async function readFillCases(path: string, config: GenuiConfig): Promise<FillCase[]> {
  const list = await readJson(path, fillCases, 'Write cases there as [{ "text", "action", "expect": { "<field>": <value> }, "candidates": { "<lookup>": [<candidate>] } }].');
  return list.map((each) => {
    const spec = Object.hasOwn(config.actions, each.action) ? config.actions[each.action] : undefined;
    if (!spec) throw new CannotRun(`"${each.text}" in ${path} fills "${each.action}", which is not an action in the config.`);
    const unknown = Object.keys(each.expect).filter((field) => !Object.hasOwn(spec.fields, field));
    if (unknown.length > 0) throw new CannotRun(`"${each.text}" in ${path} expects ${unknown.join(", ")}, which ${each.action} has no field for.`);
    for (const field of Object.keys(each.picks)) {
      if (!Object.hasOwn(each.expect, field) || spec.fields[field]?.kind !== "entity") {
        throw new CannotRun(`"${each.text}" in ${path} needs an expected entity field for picks on "${field}".`);
      }
    }
    return { ...each, spec };
  });
}

async function defaultWriter(): Promise<Writer> {
  const { claudeWriter } = await importOr(() => import("../server/claude"), "--fill writes with @anthropic-ai/sdk: npm install @anthropic-ai/sdk");
  return claudeWriter({ entitiesTimeoutMs: WRITER_TIMEOUT_MS, textsTimeoutMs: WRITER_TIMEOUT_MS });
}

function watched(writer: Writer, failure: Failure): Writer {
  const watch = async <T>(call: () => Promise<T | null>): Promise<T | null> => {
    try {
      const answer = await call();
      if (answer === null) throw new Error("The writer gave no answer.");
      return answer;
    } catch (error) {
      failure.failed = true;
      failure.error = error;
      return null;
    }
  };
  return { entities: (input, ctx) => watch(() => writer.entities(input, ctx)), texts: (input, ctx) => watch(() => writer.texts(input, ctx)) };
}

const failed = (text: string, error: unknown) =>
  error instanceof WriterAuthError
    ? `The writer has no credential it can use (${error.message}): set ANTHROPIC_API_KEY, or run \`ant auth login\`, and run the fill again.`
    : `The writer failed on "${text}": ${messageOf(error)}`;

const FILLER = new Set(["the", "a", "an", "my", "our"]);

function search(candidates: Candidate[], query: string): Candidate[] {
  const wanted = words(query).filter((word) => !FILLER.has(word));
  if (wanted.length === 0) return [];
  return candidates.filter((each) => {
    const known = words(`${each.label} ${each.detail}`);
    return wanted.every((word) => known.some((have) => have.startsWith(word)));
  });
}

function bindingsFor(config: GenuiConfig, each: FillCase, writer: Writer): Bindings {
  const specs = Object.entries(config.actions);
  const now = each.now;
  const lookups = new Set(specs.flatMap(([, spec]) => Object.values(spec.fields).flatMap((field) => (field.lookup === undefined ? [] : [field.lookup]))));
  return {
    identify: () => ({ org: "genui-eval", user: "genui-eval" }),
    origins: [ORIGIN],
    ...(now === undefined ? {} : { now: () => new Date(now) }),
    write: writer,
    lookup: Object.fromEntries([...lookups].map((name) => [name, (query: string) => Promise.resolve(search(each.candidates[name] ?? [], query))])),
    context: Object.fromEntries(specs.filter(([, spec]) => spec.contextQuery !== undefined).map(([id]) => [id, () => Promise.resolve(null)])),
    undo: Object.fromEntries(specs.filter(([, spec]) => spec.undo === "binding").map(([id]) => [id, () => Promise.resolve()])),
    run: {},
    rateLimit: () => Promise.resolve(null),
  };
}

async function fillCard(config: GenuiConfig, each: FillCase, writer: Writer): Promise<Card> {
  const handler = createHandler(config, bindingsFor(config, each, writer));
  const body = JSON.stringify({ op: "fill", text: each.text, action: each.action, timeZone: each.timeZone });
  const response = await handler(new Request(`${ORIGIN}/genui`, { method: "POST", headers: { "Content-Type": "application/json", Origin: ORIGIN }, body }));
  if (!response.ok || !response.body) throw new CannotRun(`The fill for "${each.text}" answered ${String(response.status)}: ${await response.text()}`);
  const fill: Fill = { text: each.text, status: "filling", set: [], steps: [] };
  let card: Card = { ...newCard(each.action, "app"), fill };
  for await (const line of readNdjson(response.body)) card = applyLine(card, card.fill ?? fill, line, each.spec);
  if (card.fill?.status !== "done" || !card.fill.steps.some(({ step }) => step === "parse")) {
    throw new CannotRun(`The fill for "${each.text}" did not finish all steps. Check the parser and the response stream.`);
  }
  return card;
}

const idOf = (value: JsonValue): JsonValue => (isJsonObject(value) && typeof value["id"] === "string" ? value["id"] : value);

function compare(each: FillCase, card: Card): FieldResult[] {
  return Object.entries(each.expect).map(([field, expected]) => {
    const kind = each.spec.fields[field]?.kind;
    const value = card.fields[field] ?? null;
    const got = kind === "entity" ? (Array.isArray(value) ? value.map(idOf) : idOf(value)) : value;
    const valueMatches =
      kind === "text" && typeof got === "string" && typeof expected === "string" ? normalise(got) === normalise(expected) : canonicalJson(got) === canonicalJson(expected);
    const picks = card.picks.filter((one) => one.field === field && one.chosen === null).flatMap((one) => one.candidates.map((c) => c.id));
    const expectedPicks = each.picks[field] ?? [];
    const matched = valueMatches && canonicalJson([...picks].sort()) === canonicalJson([...expectedPicks].sort());
    return { field, matched, got, expected, picks, expectedPicks };
  });
}

export async function runFill(config: GenuiConfig, cases: FillCase[], write: Writer | undefined, out: (line: string) => void): Promise<boolean> {
  const failure: Failure = { failed: false, error: undefined };
  const writer = watched(write ?? (await defaultWriter()), failure);
  let matched = 0;
  let total = 0;
  for (const each of cases) {
    const card = await fillCard(config, each, writer);
    if (failure.failed) throw new CannotRun(failed(each.text, failure.error));
    const results = compare(each, card);
    out(fieldLines(each.text, each.action, results).join("\n"));
    matched += results.filter((result) => result.matched).length;
    total += results.length;
  }
  out(passRate(matched, total));
  return matched !== total;
}
