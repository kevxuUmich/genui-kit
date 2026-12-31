import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";

const KIT = join(import.meta.dirname, "../src/react/kit");
const css = readFileSync(join(KIT, "kit.css"), "utf8");
const views = readdirSync(KIT).filter((name) => name.endsWith(".tsx")).map((name) => readFileSync(join(KIT, name), "utf8")).join("\n");
const found = (text: string, pattern: RegExp) => new Set(Array.from(text.matchAll(pattern), ([, name]) => name));

test("every class the kit writes is styled, and every styled class is written", () => {
  expect([...found(css, /\.(genui-[a-z-]+)/gu)].sort()).toEqual([...found(views, /(?<=["\s])(genui-[a-z-]+)(?=["\s])/gu)].sort());
});

test("every variable the stylesheet reads is set by the card", () => {
  const card = readFileSync(join(KIT, "card.tsx"), "utf8");
  const colors = ["ground", "field", "text", "quiet", "line", "accent", "on-field", "quiet-on-field", "on-accent", "tint", "on-tint", "quiet-on-tint", "mark"];
  const sizes = found(card, /"--genui-([a-z-]+)"/gu);
  for (const name of found(css, /var\(--genui-([a-z-]+)\)/gu)) expect([...colors, ...sizes]).toContain(name);
});

test("a rule reaches only the kit's own elements", () => {
  const inside = css.replace(/@(?:media|container)[^{]*\{/gu, "").replace(/\{[^}]*\}/gu, ";").split(";").map((rule) => rule.replace("}", "").trim());
  const selectors = inside.filter(Boolean).flatMap((rule) => rule.split(/,(?![^(]*\))/u)).map((selector) => selector.trim());
  expect(selectors.length).toBeGreaterThan(80);
  expect(selectors.filter((selector) => !selector.startsWith(".genui-"))).toEqual([]);
});
