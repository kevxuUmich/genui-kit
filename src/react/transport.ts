import * as z from "zod/mini";
import { checkPart, readNdjson, uncertainRun, uncertainStatus, type ContextAnswer, type Decision, type FillLine, type JsonValue, type ObserveEvent, type RouteRequest, type RunAnswer, type RunRequest, type View, type ViewLine } from "../core";

export type TransportOptions = { signal: AbortSignal; messageId: string; timeZone: string };
export type ErrorOp = "decide" | "fill" | "context" | "run" | "observe" | "corrections" | "generate";
export type OnError = (op: ErrorOp, error: unknown) => void;
export type Transport = {
  decide(text: string, o: TransportOptions): Promise<Decision>;
  fill(request: { text: string; action: string }, o: TransportOptions): AsyncIterable<FillLine>;
  context(request: { action: string; query: JsonValue | null }, o: TransportOptions): Promise<ContextAnswer>;
  run(request: Omit<RunRequest, "op" | "timeZone">, o: TransportOptions): Promise<RunAnswer>;
  observe(event: ObserveEvent, o: TransportOptions): Promise<void>;
};

export type ViewRequest = { text: string; previous?: View };
export type ViewTransport = { generate(request: ViewRequest, o: TransportOptions): AsyncIterable<ViewLine> };

export class TransportError extends Error {
  readonly status: number;
  readonly code: string;
  constructor(status: number, code: string) {
    super(`The route answered ${String(status)} (${code}).`);
    this.name = "TransportError";
    this.status = status;
    this.code = code;
  }
}

export function runFailure(error: unknown): Extract<RunAnswer, { ok: false }> {
  if (!(error instanceof TransportError) || uncertainStatus(error.status) || error.code === "bad_response" || error.code === "key_conflict") return uncertainRun;
  return { ok: false, error: "The action did not run." };
}

const json = z.json();
const fields = z.record(z.string(), json);
const candidate = z.object({ id: z.string(), label: z.string(), detail: z.string(), value: json });
const decided = z.object({
  decision: z.object({
    action: z.string(),
    probabilities: z.record(z.string(), z.number()),
    source: z.enum(["user", "pin", "model", "offline"]),
    model: z.nullable(z.string()),
    confidence: z.optional(z.number()),
  }),
});
const contextAnswer = z.object({ context: json, account: z.nullable(z.object({ id: z.string(), label: z.string() })) });
const runAnswer = z.discriminatedUnion("ok", [z.object({ ok: z.literal(true), result: json }), z.object({ ok: z.literal(false), error: z.string(), mayHaveRun: z.optional(z.boolean()) })]);
const fillLine = z.discriminatedUnion("step", [
  z.object({ step: z.literal("parse"), fields, ms: z.number() }),
  z.object({ step: z.literal("entities"), queries: z.record(z.string(), z.array(z.string())), ms: z.number() }),
  z.object({
    step: z.literal("lookup"),
    field: z.string(),
    query: z.string(),
    value: z.optional(candidate),
    candidates: z.optional(z.array(candidate)),
    miss: z.optional(z.literal(true)),
    ms: z.number(),
  }),
  z.object({ step: z.literal("texts"), fields, ms: z.number() }),
  z.object({ step: z.literal("end"), complete: z.boolean(), missing: z.array(z.string()), picks: z.array(z.string()) }),
]);

const part = z.unknown().check(z.refine((value) => checkPart(value) !== null));
const viewLine = z.union([z.object({ title: z.string() }), z.object({ part }), z.object({ lead: z.string() }), z.object({ end: z.enum(["done", "none", "cut"]) })]);

function checked<T>(schema: z.ZodMiniType<T>, value: unknown, status: number): T {
  const parsed = schema.safeParse(value);
  if (!parsed.success) throw new TransportError(status, "bad_response");
  return parsed.data;
}

async function answerOf<T>(response: Response, schema: z.ZodMiniType<T>): Promise<T> {
  const body: unknown = await response.json().catch(() => undefined);
  return checked(schema, body, response.status);
}

async function failure(response: Response): Promise<TransportError> {
  const body: unknown = await response.json().catch(() => null);
  const code = typeof body === "object" && body !== null && "error" in body && typeof body.error === "string" ? body.error : "unknown";
  return new TransportError(response.status, code);
}

async function* linesOf<T>(response: Response, schema: z.ZodMiniType): AsyncGenerator<T> {
  if (!response.body) return;
  try {
    for await (const line of readNdjson<unknown>(response.body)) yield checked(schema, line, response.status) as T;
  } catch (error) {
    throw error instanceof SyntaxError ? new TransportError(response.status, "bad_response") : error;
  }
}

export function fetchTransport(url: string, options: { fetch?: typeof fetch; headers?: Record<string, string> } = {}): Transport & ViewTransport {
  const send = options.fetch ?? ((input: RequestInfo | URL, init?: RequestInit) => fetch(input, init));
  async function post(request: RouteRequest, signal: AbortSignal): Promise<Response> {
    const headers = { ...options.headers, "Content-Type": "application/json" };
    const response = await send(url, { method: "POST", headers, body: JSON.stringify(request), signal });
    if (!response.ok) throw await failure(response);
    return response;
  }
  return {
    decide: async (text, o) => (await answerOf(await post({ op: "decide", text, timeZone: o.timeZone }, o.signal), decided)).decision as Decision,
    async *fill(request, o) {
      yield* linesOf<FillLine>(await post({ op: "fill", ...request, timeZone: o.timeZone }, o.signal), fillLine);
    },
    async *generate(request, o) {
      yield* linesOf<ViewLine>(await post({ op: "generate", ...request, timeZone: o.timeZone }, o.signal), viewLine);
    },
    context: async (request, o) => answerOf(await post({ op: "context", ...request, timeZone: o.timeZone }, o.signal), contextAnswer),
    run: async (request, o) => answerOf(await post({ op: "run", ...request, timeZone: o.timeZone }, o.signal), runAnswer),
    observe: async (event, o) => {
      await post({ op: "observe", event, timeZone: o.timeZone }, o.signal);
    },
  };
}
