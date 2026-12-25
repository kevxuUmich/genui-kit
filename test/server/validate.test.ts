import { expect, test } from "vitest";
import type { ActionSpec, GenuiConfig } from "../../src/core";
import { validateConfig } from "../../src/server";
import { config } from "../fixtures/config";

const base = (actions: Record<string, ActionSpec>): GenuiConfig => ({ question: "q", none: "n", actions });
const act = (criterion: string, extra: Partial<ActionSpec> = {}): ActionSpec => ({
  label: criterion, criterion, examples: [], fields: {}, ...extra,
});
const none = () => ({});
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
  ["an undo with no binding", base({ a: act("A", { effects: none, undo: "binding" }) }), {}, '"a" says undo: "binding" and has no undo binding.'],
  ["an undo with no effects", base({ a: act("A", { undo: "binding" }) }), undefined, '"a" has an undo and no effects, so it always asks.'],
  ["an effects binding with no effects", base({ a: act("A") }), { effects: { a: none } }, '"a" has an effects binding and no effects in the config.'],
  ["an effects binding for an unknown action", base({ a: act("A") }), { effects: { b: none } }, 'The effects binding "b" names no action.'],
  ["an undo binding for an unknown action", base({ a: act("A") }), { undo: { toString: none } }, 'The undo binding "toString" names no action.'],
  ["an undo that is neither kind", base({ a: act("A", { undo: "yes" as "binding" }) }), undefined, "actions.a.undo"],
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

test("an action that is described, undone and always asked about is accepted", () => {
  const cfg = base({ a: act("A", { effects: none, undo: "binding", alwaysAsk: true }), b: act("B", { effects: none, undo: "not_needed" }) });
  expect(() => { validateConfig(cfg); }).not.toThrow();
  expect(() => { validateConfig(cfg, { effects: { a: none }, undo: { a: none } }); }).not.toThrow();
});

test("a config whose shape is wrong says where", () => {
  const typo = { ...config, actions: { a: { ...act("A"), fields: { to: { label: "To", kind: "entitiy" } } } } } as unknown as GenuiConfig;
  expect(() => { validateConfig(typo); }).toThrow("actions.a.fields.to.kind");
});
