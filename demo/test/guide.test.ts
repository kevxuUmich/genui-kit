import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { expect, test } from "vitest";
import { SOURCES } from "../aliases";

const REPO = new URL("../../", import.meta.url);
const read = (path: string) => readFileSync(new URL(path, REPO), "utf8");
const GUIDE = read("docs/add-a-look-alike.md");
const kinds = () => readdirSync(new URL("demo/cards/", REPO)).filter((name) => statSync(new URL(`demo/cards/${name}`, REPO)).isDirectory());
const expand = (path: string) => (path.includes("<kind>") ? kinds().map((kind) => path.replace("<kind>", kind)) : [path]);
const spans = (text: string) => [...text.matchAll(/`([^`\n]+)`/gu)].map((match) => match[1] ?? "");

function exportsOf(source: string): Set<string> {
  const declared = [...source.matchAll(/export\s+(?:declare\s+)?(?:async\s+)?(?:function\*?|const|let|class|type|interface|enum)\s+([\w$]+)/gu)].map((match) => match[1] ?? "");
  const listed = [...source.matchAll(/export\s+(?:type\s+)?\{([^}]*)\}/gu)].flatMap((match) =>
    (match[1] ?? "").split(",").map((part) => part.trim().replace(/^type\s+/u, "").split(/\s+as\s+/u).pop()?.trim() ?? ""),
  );
  return new Set([...declared, ...listed].filter(Boolean));
}

test("every path the guide names exists", () => {
  const prose = GUIDE.replace(/^```[\s\S]*?^```/gmu, "");
  const paths = spans(prose).filter((span) => /^(demo|docs|src|test)\//u.test(span)).flatMap(expand);
  expect(kinds().length).toBeGreaterThan(0);
  expect(paths.filter((path) => !existsSync(new URL(path, REPO)))).toEqual([]);
});

test("every export the guide names exists where it says", () => {
  const table = GUIDE.slice(GUIDE.indexOf("## Files and exports"));
  const rows = [...table.matchAll(/^\| `([^`]+)` \| (.+) \|$/gmu)].map(([, where = "", names = ""]) => ({ where, names: spans(names) }));
  const missing = rows.flatMap(({ where, names }) =>
    (SOURCES[where] ? [SOURCES[where]] : expand(where)).flatMap((file) => {
      const exported = existsSync(new URL(file, REPO)) ? exportsOf(read(file)) : new Set<string>();
      return names.filter((name) => !exported.has(name)).map((name) => `${name} in ${file}`);
    }),
  );
  expect(rows.length).toBeGreaterThan(5);
  expect(missing).toEqual([]);
});

test("the design system lives in the docs and links to the demo's actual tokens and cards", () => {
  const guide = read("docs/design-system.md");
  expect(read("README.md")).toContain("](docs/design-system.md)");
  const links = [...guide.matchAll(/\]\(([^)#]+)\)/gu)].map((match) => match[1] ?? "");
  expect(links.filter((link) => !existsSync(new URL(`docs/${link}`, REPO)))).toEqual([]);
  for (const kind of kinds()) expect(links).toContain(`../demo/cards/${kind}/Card.tsx`);
  const tokens = read("demo/src/tokens.css");
  for (const name of spans(guide).filter((span) => span.startsWith("--"))) expect(tokens).toContain(`${name}:`);
  expect(existsSync(new URL("demo/design.html", REPO)), "Keep the design system in docs/design-system.md").toBe(false);
});
