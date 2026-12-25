import type { JsonObject } from "@kevinxu-cmd/genui-kit";
import { fetchTransport, type AllowanceTransport, type Transport, type ViewTransport } from "@kevinxu-cmd/genui-kit/react";
import { createGate, createHandler, memoryAllowances, type Bindings, type GateAnswer } from "@kevinxu-cmd/genui-kit/server";
import { demoBindings } from "./bindings";
import config from "./genui.config";
import { recordedClassifier, recordedWriter, recordings } from "./recordings/bindings";
import { recordedGenerator, recordedViews } from "./recordings/views";

const ROUTE = "https://local.invalid/api/genui";
const WHO = { org: "demo", user: "local" };

export type LocalTransport = Transport & ViewTransport & AllowanceTransport;
type Local = { transport: LocalTransport; callAsAgent: (tool: string, args: JsonObject) => Promise<GateAnswer> };

function localBindings(now?: () => Date): Bindings {
  const bindings = demoBindings({
    identify: () => WHO,
    origins: () => true,
    classify: recordedClassifier(recordings),
    write: recordedWriter(recordings),
    generate: recordedGenerator(recordedViews),
    allowances: memoryAllowances(),
  });
  return { ...bindings, rateLimit: () => Promise.resolve(null), ...(now ? { now } : {}) };
}

export const localRoute = (now?: () => Date): ((request: Request) => Promise<Response>) => createHandler(config, localBindings(now));

export function createLocal(now?: () => Date): Local {
  const bindings = localBindings(now);
  const route = createHandler(config, bindings);
  const gate = createGate(config, bindings);
  return {
    transport: fetchTransport(ROUTE, { fetch: (input, init) => route(new Request(input, init)) }),
    callAsAgent: (tool, args) => gate({ tool, args, key: crypto.randomUUID(), who: WHO, request: new Request(ROUTE), timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone }),
  };
}

export const { transport: localTransport, callAsAgent } = createLocal();
