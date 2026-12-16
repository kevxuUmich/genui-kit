import { createHandler } from "genui-kit/server";
import { claudeWriter } from "genui-kit/server/claude";
import { typesafeClassifier } from "genui-kit/server/typesafe";
import { demoBindings } from "../src/bindings";
import config from "../src/genui.config";
import { readVisitor, visitorOf } from "./visitor";

export type Env = { TYPESAFE_API_KEY?: string; ANTHROPIC_API_KEY?: string };
type Handler = (request: Request) => Promise<Response>;

const ROUTE = "/api/genui";
const handlers = new Map<string, Handler>();

function identify(request: Request) {
  const id = readVisitor(request);
  return id === null ? null : { org: "demo", user: id };
}

function handlerFor(origin: string, env: Env): Handler {
  const known = handlers.get(origin);
  if (known) return known;
  const { TYPESAFE_API_KEY: typesafe, ANTHROPIC_API_KEY: anthropic } = env;
  const handler = createHandler(
    config,
    demoBindings({
      identify,
      origins: [origin],
      ...(typesafe ? { classify: typesafeClassifier({ apiKey: typesafe }) } : {}),
      ...(anthropic ? { write: claudeWriter({ apiKey: anthropic }) } : {}),
    }),
  );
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
    if (!env.TYPESAFE_API_KEY && !env.ANTHROPIC_API_KEY) return Promise.resolve(Response.json({ error: "cap" }, { status: 429 }));
    return answer(request, env, url.origin);
  },
};
