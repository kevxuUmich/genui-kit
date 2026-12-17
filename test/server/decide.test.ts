import { expect, test, vi } from "vitest";
import { createHandler, type ClassifyInput } from "../../src/server";
import { config } from "../fixtures/config";
import { bindings, classifier, post } from "./request";

const decide = (text: string) => post({ op: "decide", text, timeZone: "America/New_York" });
const answer = { probabilities: { send_email: 0.9, create_event: 0.04, post_message: 0.03, none: 0.03 }, model: "m-1" };

test("the model decides when there is one", async () => {
  const handle = createHandler(config, bindings({ classify: classifier(async () => answer) }));
  const body = (await (await handle(decide("email dana the q3 deck"))).json()) as { decision: unknown };
  expect(body.decision).toMatchObject({ action: "send_email", source: "model", model: "m-1" });
});

test("a failing model falls back to the offline matcher", async () => {
  const handle = createHandler(config, bindings({ classify: classifier(async () => { throw new Error("down"); }) }));
  const body = (await (await handle(decide("email dana the q3 deck"))).json()) as { decision: unknown };
  expect(body.decision).toMatchObject({ source: "offline", model: "offline" });
});

test("decisions are cached within an org, and never across orgs", async () => {
  const classify = vi.fn(async () => answer);
  let org = "o1";
  const handle = createHandler(config, bindings({ classify: classifier(classify), identify: () => ({ org, user: "u1" }) }));
  await handle(decide("Email Dana the Q3 deck"));
  await handle(decide("email dana the q3 deck!"));
  expect(classify).toHaveBeenCalledTimes(1);
  org = "o2";
  await handle(decide("email dana the q3 deck"));
  expect(classify).toHaveBeenCalledTimes(2);
});

test("the model sees every action and none, by id and criterion", async () => {
  let seen: ClassifyInput | undefined;
  const handle = createHandler(config, bindings({ classify: classifier(async (input) => { seen = input; return answer; }) }));
  await handle(decide("email dana the q3 deck"));
  expect(seen).toEqual({
    question: config.question,
    none: config.none,
    options: [
      { name: "send_email", definition: config.actions.send_email.criterion },
      { name: "create_event", definition: config.actions.create_event.criterion },
      { name: "post_message", definition: config.actions.post_message.criterion },
    ],
    text: "email dana the q3 deck",
  });
});

test("the default limit answers 429 after 120 decisions a minute", async () => {
  const handle = createHandler(config, bindings());
  for (let i = 0; i < 120; i++) expect((await handle(decide("email dana"))).status).toBe(200);
  const limited = await handle(decide("email dana"));
  expect(limited.status).toBe(429);
  expect(await limited.json()).toEqual({ error: "limit" });
});
