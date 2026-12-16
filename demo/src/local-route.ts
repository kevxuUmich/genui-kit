import { fetchTransport, type Transport } from "genui-kit/react";
import { createHandler } from "genui-kit/server";
import { demoBindings } from "./bindings";
import config from "./genui.config";
import { recordedClassifier, recordedWriter, recordings } from "./recordings/bindings";

const ROUTE = "https://local.invalid/api/genui";

export function localRoute(now?: () => Date): (request: Request) => Promise<Response> {
  const bindings = demoBindings({
    identify: () => ({ org: "demo", user: "local" }),
    origins: () => true,
    classify: recordedClassifier(recordings),
    write: recordedWriter(recordings),
  });
  return createHandler(config, { ...bindings, rateLimit: () => Promise.resolve(null), ...(now ? { now } : {}) });
}

const route = localRoute();

export const localTransport: Transport = fetchTransport(ROUTE, { fetch: (input, init) => route(new Request(input, init)) });
