import { createHandler, WriterAuthError, type Classifier, type Generator, type Writer } from "@kevinxu-cmd/genui-kit/server";
import { claudeGenerator, claudeWriter } from "@kevinxu-cmd/genui-kit/server/claude";
import { geminiClassifier } from "@kevinxu-cmd/genui-kit/server/gemini";
import { typesafeClassifier } from "@kevinxu-cmd/genui-kit/server/typesafe";
import { demoBindings } from "../src/bindings";
import config from "../src/genui.config";
import { demoRateLimit } from "./limits";
import { readVisitor, visitorOf } from "./visitor";

export { DailyCap } from "./daily-cap";

export type Env = Cloudflare.Env & { GEMINI_API_KEY?: string; TYPESAFE_API_KEY?: string; ANTHROPIC_API_KEY?: string };
type Handler = (request: Request) => Promise<Response>;

const ROUTE = "/api/genui";
const handlers = new Map<string, Handler>();

function identify(request: Request) {
  const id = readVisitor(request);
  return id === null ? null : { org: "demo", user: id };
}

function textless(error: unknown): Error {
  if (error instanceof WriterAuthError) return new WriterAuthError();
  const status = typeof error === "object" && error !== null && "status" in error && typeof error.status === "number" ? error.status : null;
  const quiet = new Error(status === null ? "its message is withheld" : `HTTP ${String(status)}`);
  quiet.name = error instanceof Error ? error.name : "Error";
  return quiet;
}

const quietly =
  <A extends unknown[], R>(call: (...args: A) => Promise<R>) =>
  (...args: A): Promise<R> =>
    call(...args).catch((error: unknown) => {
      throw textless(error);
    });

function classifier({ GEMINI_API_KEY: gemini, TYPESAFE_API_KEY: typesafe, TYPESAFE_DEFAULT_MODEL }: Env): Classifier | null {
  const model = TYPESAFE_DEFAULT_MODEL.trim();
  const chosen = gemini
    ? geminiClassifier({ apiKey: gemini })
    : typesafe
      ? typesafeClassifier({ apiKey: typesafe, ...(model ? { model } : {}) })
      : null;
  return chosen && { maxOptions: chosen.maxOptions, classify: quietly((input, ctx) => chosen.classify(input, ctx)) };
}

function writer(apiKey: string): Writer {
  const claude = claudeWriter({ apiKey });
  return { entities: quietly((input, ctx) => claude.entities(input, ctx)), texts: quietly((input, ctx) => claude.texts(input, ctx)) };
}

function generator(apiKey: string): Generator {
  const claude = claudeGenerator({ apiKey });
  return async function* (input, ctx) {
    try {
      yield* claude(input, ctx);
    } catch (error) {
      throw textless(error);
    }
  };
}

function handlerFor(origin: string, env: Env): Handler {
  const known = handlers.get(origin);
  if (known) return known;
  const classify = classifier(env);
  const { ANTHROPIC_API_KEY: anthropic } = env;
  const bindings = demoBindings({
    identify,
    origins: [origin],
    ...(classify ? { classify } : {}),
    ...(anthropic ? { write: writer(anthropic), generate: generator(anthropic) } : {}),
  });
  const handler = createHandler(config, { ...bindings, rateLimit: demoRateLimit(env) });
  handlers.set(origin, handler);
  return handler;
}

async function answer(request: Request, env: Env, origin: string): Promise<Response> {
  const visitor = visitorOf(request);
  const handler = handlerFor(origin, env);
  if (visitor.cookie === null) return handler(request);
  const headers = new Headers(request.headers);
  headers.set("Cookie", `gk_visitor=${visitor.id}`);
  const response = await handler(new Request(request, { headers }));
  const named = new Response(response.body, response);
  named.headers.append("Set-Cookie", visitor.cookie);
  return named;
}

export default {
  fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname !== ROUTE) return Promise.resolve(Response.json({ error: "not_found" }, { status: 404 }));
    if (!env.GEMINI_API_KEY && !env.TYPESAFE_API_KEY && !env.ANTHROPIC_API_KEY) return Promise.resolve(Response.json({ error: "cap" }, { status: 429 }));
    return answer(request, env, url.origin);
  },
} satisfies ExportedHandler<Env>;
