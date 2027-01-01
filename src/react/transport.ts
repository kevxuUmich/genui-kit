import * as z from "zod/mini";
import { checkPart, readNdjson, uncertainRun, uncertainStatus, type Allowance, type AllowanceDraft, type AllowanceStatus, type ContextAnswer, type Decision, type DesignAnswer, type DesignRequest, type DrawAnswer, type DrawRequest, type FillLine, type JsonValue, type ObserveEvent, type RouteRequest, type RunAnswer, type RunRequest, type UndoAnswer, type View, type ViewLine } from "../core";

export type TransportOptions = { signal: AbortSignal; messageId: string; timeZone: string };
export type ErrorOp = "decide" | "fill" | "context" | "run" | "observe" | "corrections" | "generate" | "design" | "draw" | "allowances" | "grant" | "revoke" | "undo";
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
export type DesignTransport = {
  design(request: Pick<DesignRequest, "tool">, o: TransportOptions): Promise<DesignAnswer>;
  checkTool?(request: Pick<DesignRequest, "tool">, o: TransportOptions): Promise<void>;
};
export type DrawTransport = { draw(request: Omit<DrawRequest, "op" | "timeZone">, o: TransportOptions): Promise<DrawAnswer> };
export type AllowanceTransport = {
  allowances(o: TransportOptions): Promise<AllowanceStatus[]>;
  grant(allowance: AllowanceDraft, o: TransportOptions): Promise<Allowance>;
  revoke(id: string, o: TransportOptions): Promise<void>;
  undo(request: { action: string; key: string }, o: TransportOptions): Promise<UndoAnswer>;
};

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
const party = z.object({ id: z.string(), label: z.string() });
const contextAnswer = z.object({ context: json, account: z.nullable(party) });
const allowance = z.object({
  id: z.string(),
  grantedAt: z.string(),
  action: z.string(),
  to: z.array(party),
  item: z.nullable(party),
  money: z.nullable(z.object({ currency: z.string(), each: z.number(), total: z.number() })),
  times: z.number(),
  days: z.number(),
});
const reason = z.discriminatedUnion("kind", [
  z.object({ kind: z.enum(["undescribed", "always_asks", "irreversible"]) }),
  z.object({ kind: z.literal("incomplete"), fields: z.array(z.string()) }),
  z.object({ kind: z.literal("money"), money: z.object({ amount: z.number(), currency: z.string() }) }),
  z.object({ kind: z.literal("social"), reaches: z.array(party) }),
  z.object({ kind: z.literal("over_limit"), by: z.enum(["each", "total", "times"]), allowance }),
]);
const failed = { ok: z.literal(false), error: z.string() };
const runAnswer = z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(true), result: json }),
  z.object({ ...failed, mayHaveRun: z.optional(z.boolean()), reasons: z.optional(z.array(reason)) }),
]);
const allowancesAnswer = z.object({ allowances: z.array(z.object({ allowance, used: z.object({ times: z.number(), amount: z.number() }) })) });
const grantAnswer = z.object({ allowance });
const designAnswer = z.object({ parts: z.record(z.string(), z.string()), style: fields, complete: z.boolean() });
const drawAnswer = z.object({ html: z.string() });
const okAnswer = z.object({ ok: z.literal(true) });
const undoAnswer = z.discriminatedUnion("ok", [okAnswer, z.object(failed)]);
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

export function fetchTransport(url: string, options: { fetch?: typeof fetch; headers?: Record<string, string> } = {}): Transport & ViewTransport & DesignTransport & DrawTransport & AllowanceTransport {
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
    checkTool: async (request, o) => {
      const response = await post({ op: "design", ...request, timeZone: o.timeZone, checkOnly: true }, o.signal);
      if (response.status !== 204) throw new TransportError(response.status, "bad_response");
    },
    design: async (request, o) => answerOf(await post({ op: "design", ...request, timeZone: o.timeZone }, o.signal), designAnswer),
    draw: async (request, o) => answerOf(await post({ op: "draw", ...request, timeZone: o.timeZone }, o.signal), drawAnswer),
    context: async (request, o) => answerOf(await post({ op: "context", ...request, timeZone: o.timeZone }, o.signal), contextAnswer),
    run: async (request, o) => answerOf(await post({ op: "run", ...request, timeZone: o.timeZone }, o.signal), runAnswer),
    observe: async (event, o) => {
      await post({ op: "observe", event, timeZone: o.timeZone }, o.signal);
    },
    allowances: async (o) => (await answerOf(await post({ op: "allowances", timeZone: o.timeZone }, o.signal), allowancesAnswer)).allowances,
    grant: async (draft, o) => (await answerOf(await post({ op: "grant", allowance: draft, timeZone: o.timeZone }, o.signal), grantAnswer)).allowance,
    revoke: async (id, o) => {
      await answerOf(await post({ op: "revoke", id, timeZone: o.timeZone }, o.signal), okAnswer);
    },
    undo: async (request, o) => answerOf(await post({ op: "undo", ...request, timeZone: o.timeZone }, o.signal), undoAnswer),
  };
}
