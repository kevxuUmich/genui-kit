import { checkLead, checkPart, checkTitle, VIEW_LIMITS, type GenerateRequest, type Part, type ViewLine } from "../../core";
import type { Ctx, GenerateChunk, Generator } from "../bindings";
import { failureLog, routeError, type FailureLog } from "../errors";
import { ndjsonResponse } from "../ndjson";

async function* viewLines(chunks: () => AsyncIterable<GenerateChunk>, text: string, signal: AbortSignal, log: FailureLog): AsyncGenerator<ViewLine> {
  let titled = false;
  let offered = 0;
  const drawn: Part[] = [];
  try {
    for await (const chunk of chunks()) {
      if ("title" in chunk) {
        const title = checkTitle(chunk.title);
        if (title !== null && !titled) yield { title };
        titled ||= title !== null;
        continue;
      }
      if ("lead" in chunk) {
        const lead = checkLead(chunk.lead, drawn);
        if (lead !== null && drawn.length > 0) yield { lead };
        continue;
      }
      if (drawn.length === VIEW_LIMITS.parts) break;
      offered += 1;
      const part = checkPart(chunk.part);
      if (!part) continue;
      if (!titled) yield { title: checkTitle(text) ?? text };
      titled = true;
      yield { part };
      drawn.push(part);
    }
    yield { end: drawn.length > 0 ? "done" : offered > 0 ? "cut" : "none" };
  } catch (error) {
    if (error instanceof Response && !titled) throw error;
    if (!signal.aborted) log("the view generator", error);
    yield { end: "cut" };
  }
}

async function* resumed(first: IteratorResult<ViewLine>, rest: AsyncGenerator<ViewLine>): AsyncGenerator<ViewLine> {
  try {
    if (first.done === true) return;
    yield first.value;
    yield* rest;
  } finally {
    await rest.return(undefined);
  }
}

export function createGenerate(generate: Generator | undefined) {
  const log = failureLog();
  return async ({ text, previous }: GenerateRequest, ctx: Ctx): Promise<Response> => {
    if (!generate) return routeError(501, "unsupported");
    const left = new AbortController();
    const signal = AbortSignal.any([ctx.signal, left.signal]);
    const lines = viewLines(() => generate({ text, previous: previous ?? null }, { ...ctx, signal }), text, signal, log);
    const first = await lines.next();
    return ndjsonResponse(resumed(first, lines), () => { left.abort(); });
  };
}
