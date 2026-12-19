import { existsSync, readdirSync, readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { sentenceBreaks } from "./prose";

type Manifest = { name: string; scripts: Record<string, string>; exports: Record<string, unknown>; dependencies?: Record<string, string>; devDependencies?: Record<string, string>; peerDependencies?: Record<string, string> };
const REPO = new URL("../../", import.meta.url);
const SKIP = /(^|\/)(node_modules|build|\.react-router|\.wrangler|test-results|playwright-report|fixtures)(\/|$)/u;
const read = (path: string) => readFileSync(new URL(path, REPO), "utf8");
const filesIn = (dir: string, pattern: RegExp) =>
  existsSync(new URL(dir, REPO))
    ? readdirSync(new URL(dir, REPO), { recursive: true, encoding: "utf8" })
        .filter((path) => pattern.test(path) && !SKIP.test(path))
        .map((path) => `${dir}${path}`)
    : [];
const root = JSON.parse(read("package.json")) as Manifest;
const site = JSON.parse(read("site/package.json")) as Manifest;
const MARKDOWN = [...filesIn("site/content/", /\.mdx$/u), "docs/site.md"];
const COPIED = [...filesIn("site/content/", /\.mdx$/u), ...filesIn("site/examples/", /\.tsx?$/u)];
const WORDS = [...COPIED, ...filesIn("site/app/", /\.tsx?$/u), "docs/site.md"];

test("sentenceBreaks finds two sentences on one line, and passes code, tables and abbreviations", () => {
  expect(sentenceBreaks("One. Two.")).toEqual([1]);
  expect(sentenceBreaks("Mount it, e.g. in Next.js, and call it.\nThen run it.")).toEqual([]);
  expect(sentenceBreaks("```\nA. B.\n```")).toEqual([]);
  expect(sentenceBreaks("| A. B | C |")).toEqual([]);
  expect(sentenceBreaks("Call `a. B` once.")).toEqual([]);
});

test("no file on the site, nor docs/site.md, uses an em dash", () => {
  const found = [...filesIn("site/", /\.(mdx?|tsx?|css|json|jsonc|ya?ml|mjs)$/u), "docs/site.md"].filter((path) => read(path).includes("\u2014"));
  expect(found).toEqual([]);
});

test("Markdown on the site puts one sentence on each line", () => {
  expect(MARKDOWN.flatMap((path) => sentenceBreaks(read(path)).map((line) => `${path}:${String(line)}`))).toEqual([]);
});

test("every install command names the package or one of its peers, and every import a package the repo has or one of its own entries", () => {
  const peers = new Set([root.name, ...Object.keys(root.peerDependencies ?? {})]);
  const known = new Set([root, site].flatMap((manifest) => [...Object.keys(manifest.dependencies ?? {}), ...Object.keys(manifest.devDependencies ?? {})]));
  const entries = new Set(Object.keys(root.exports).map((key) => key.replace(/^\./u, root.name)));
  const packageOf = (specifier: string) => specifier.split("/").slice(0, specifier.startsWith("@") ? 2 : 1).join("/");
  const wrong = COPIED.flatMap((path) => {
    const text = read(path);
    const installs = [...text.matchAll(/npm (?:install|i) ([^\n`]+)/gu)]
      .flatMap(([, args]) => (args ?? "").split(/\s+/u))
      .filter((arg) => arg !== "" && !arg.startsWith("-"))
      .map((arg) => arg.replace(/(?<=.)@[^/@]*$/u, ""))
      .filter((name) => !peers.has(name));
    const imports = [...text.matchAll(/from "([^."/][^"]*)"/gu)]
      .map(([, specifier]) => specifier ?? "")
      .filter((specifier) => !entries.has(specifier) && !known.has(packageOf(specifier)) && !specifier.startsWith("node:"));
    return [...installs, ...imports].map((name) => `${path}: ${name}`);
  });
  expect(wrong).toEqual([]);
});

test("every npm run on the site names a script the repo has", () => {
  const missing = WORDS.flatMap((path) => [...read(path).matchAll(/npm run ([\w:-]+)/gu)].map(([, script]) => script ?? "").filter((script) => !(script in root.scripts)).map((script) => `${path}: ${script}`));
  expect(missing).toEqual([]);
});
