import { createOfflineMatcher, defineConfig, type FieldsOf, type RouteRequest } from "@kevinxu-cmd/genui-kit";
import { createHandler, type Bindings } from "@kevinxu-cmd/genui-kit/server";
import { assertIdempotentRun } from "@kevinxu-cmd/genui-kit/server/testing";

export const config = defineConfig({
  question: "What should happen?",
  none: "No action",
  actions: {
    save: {
      label: "Save",
      criterion: "Save a note",
      examples: ["save a note"],
      fields: { body: { label: "Note", kind: "text", required: true } },
    },
  },
});

const origin = "https://consumer.example";
const text = "save a note about lunch";
const request = (body: RouteRequest) => new Request(origin, {
  method: "POST",
  headers: { "Content-Type": "application/json", Origin: origin },
  body: JSON.stringify(body),
});

export async function verify() {
  const effects = new Set<string>();
  const makeBindings = (): Bindings => ({
    origins: [origin],
    identify: () => ({ org: "work", user: "one" }),
    run: {
      save: async (_, ctx) => {
        effects.add(ctx.key);
        return { id: ctx.key };
      },
    },
  });
  const decide = createOfflineMatcher(config);
  if (decide(text).action !== "save") throw new Error("The offline classifier lost the action");
  const handle = createHandler(config, makeBindings());
  const response = await handle(request({ op: "decide", text, timeZone: "UTC" }));
  if (!response.ok || (await response.json()).decision.action !== "save") throw new Error("The installed handler failed");
  const fields: FieldsOf<typeof config.actions.save> = { body: "Lunch" };
  await assertIdempotentRun({
    config, makeBindings, countEffects: () => effects.size,
    request: request({ op: "run", action: "save", fields, text, key: "consumer-1", timeZone: "UTC" }),
  });
}
