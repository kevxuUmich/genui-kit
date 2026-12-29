import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";

const SPACE = [0, 4, 8, 12, 16, 24, 32];
const TYPE = [12, 13, 14, 16, 20, 22];
const RULES: [property: RegExp, allowed: number[], instead: string][] = [
  [/^(?:padding|margin)(?:-[a-z-]+)?$|^(?:row-|column-)?gap$/u, SPACE, `use ${SPACE.join(", ")}px`],
  [/^font-size$|^font$/u, TYPE, `use ${TYPE.join(", ")}px`],
  [/^border(?:-[a-z-]+)?-radius$/u, [], "use a --radius token"],
];

function offScale(css: string): string[] {
  return css.split("\n").flatMap((line, index) => {
    const [, property = "", value = ""] = /^\s*([a-z-]+):\s*(.+);$/u.exec(line) ?? [];
    const sizes = [...value.matchAll(/(\d*\.?\d+)px/gu)].map(([, size]) => Number(size));
    return RULES.filter(([named, allowed]) => named.test(property) && sizes.some((size) => !allowed.includes(size))).map(([, , instead]) => `line ${String(index + 1)}: ${line.trim()} ${instead}`);
  });
}

test("a value off the scale is caught, whatever its sign or side", () => {
  const css = ".a {\n  padding: 8px 10px;\n  margin-block: -6px;\n  gap: 4px 24px;\n  font-size: 15px;\n  border-radius: 0 4px 4px 0;\n  width: 7px;\n}";
  expect(offScale(css).map((found) => found.split(":")[0])).toEqual(["line 2", "line 3", "line 5", "line 6"]);
});

test.each(readdirSync(import.meta.dirname).filter((name) => name.endsWith(".css")))("%s keeps to the spacing, type and corner scales in docs/design-system.md", (name) => {
  expect(offScale(readFileSync(join(import.meta.dirname, name), "utf8"))).toEqual([]);
});
