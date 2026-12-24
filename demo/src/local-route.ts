import { fetchTransport, type Transport, type ViewTransport } from "@kevinxu-cmd/genui-kit/react";
import { createHandler } from "@kevinxu-cmd/genui-kit/server";
import { demoBindings } from "./bindings";
import config from "./genui.config";
import { recordedClassifier, recordedWriter, recordings } from "./recordings/bindings";
import { recordedGenerator, recordedViews } from "./recordings/views";

const ROUTE = "https://local.invalid/api/genui";

export function localRoute(now?: () => Date): (request: Request) => Promise<Response> {
  const bindings = demoBindings({
    identify: () => ({ org: "demo", user: "local" }),
    origins: () => true,
    classify: recordedClassifier(recordings),
    write: recordedWriter(recordings),
    generate: recordedGenerator(recordedViews),
  });
  return createHandler(config, { ...bindings, rateLimit: () => Promise.resolve(null), ...(now ? { now } : {}) });
}

const route = localRoute();

export const localTransport: Transport & ViewTransport = fetchTransport(ROUTE, { fetch: (input, init) => route(new Request(input, init)) });
