import { expect, test } from "vitest";
import type { ActionSpec, GenuiConfig } from "../../src/core";
import { validateConfig } from "../../src/server";
import { config } from "../fixtures/config";

const base = (actions: Record<string, ActionSpec>): GenuiConfig => ({ question: "q", none: "n", actions });
const act = (criterion: string, extra: Partial<ActionSpec> = {}): ActionSpec => ({
  label: criterion, criterion, examples: [], fields: {}, ...extra,
});
const manyActions = Object.fromEntries(Array.from({ length: 255 }, (_, i) => [`action_${String(i)}`, act(`criterion ${String(i)}`)]));

const problemCases: [string, GenuiConfig, Parameters<typeof validateConfig>[1], string][] = [
  ["two actions with the same criterion", base({ a: act("Same"), b: act("Same") }), undefined, 'Actions "a" and "b" have the same criterion.'],
  [
    "more actions than the decision model takes",
    base(manyActions),
    { classify: { maxOptions: 255 } },
    'There are 255 actions; the decision model takes 255 options, one of them "none".',
  ],
  [
    "a pin claimed twice",
    base({ a: act("A", { pins: ["send an email"] }), b: act("B", { pins: ["send an email"] }) }),
    undefined,
    'Pin "send an email" is claimed by "a" and "b".',
  ],
  [
    "a tool claimed twice",
    base({ a: act("A", { tool: "mail_send" }), b: act("B", { tool: "mail_send" }) }),
    undefined,
    'Tool "mail_send" is claimed by "a" and "b".',
  ],
  ["an action named none", base({ none: act("A") }), undefined, 'No action can be named "none".'],
  ["a lookup with no binding", config, {}, 'Field "to" of "send_email" looks up "contact", which has no lookup binding.'],
  [
    "a contextQuery with no binding",
    base({ create_event: act("A", { contextQuery: () => null }) }),
    {},
    '"create_event" has a contextQuery and no context binding.',
  ],
];

test.each(problemCases)("%s", (_name, cfg, bindings, problem) => {
  expect(() => { validateConfig(cfg, bindings); }).toThrow(problem);
});

test("every problem is reported at once", () => {
  const twoProblems = base({ none: act("Same"), b: act("Same", { tool: "x" }), c: act("C", { tool: "x" }) });
  expect(() => { validateConfig(twoProblems, {}); }).toThrow(
    expect.objectContaining({ problems: expect.arrayContaining([expect.any(String), expect.any(String)]) as unknown }),
  );
});

test("without bindings, only the config's own rules are checked", () => {
  expect(() => { validateConfig(config); }).not.toThrow();
});

test("a config whose shape is wrong says where", () => {
  const typo = { ...config, actions: { a: { ...act("A"), fields: { to: { label: "To", kind: "entitiy" } } } } } as unknown as GenuiConfig;
  expect(() => { validateConfig(typo); }).toThrow("actions.a.fields.to.kind");
});
