import { existsSync, readFileSync } from "node:fs";
import { expect, test } from "vitest";

const REPO = new URL("../", import.meta.url);
const SITE = "https://genuikit.dev";
const read = (path: string) => readFileSync(new URL(path, REPO), "utf8");
const readme = read("README.md");
const links = [...readme.matchAll(/\]\(([^)\s]+)\)/gu)].map(([, link]) => link ?? "");
const slug = (heading: string) => heading.toLowerCase().replaceAll(/[^\w\s-]/gu, "").trim().replaceAll(/\s+/gu, "-");
const anchorsOf = (markdown: string) => [...markdown.matchAll(/^#+ (.+)$/gmu)].map(([, heading]) => slug(heading ?? ""));

function pageFor(link: string): string | undefined {
  const path = link.slice(SITE.length).split("#")[0] ?? "";
  return [`site/content${path}.mdx`, `site/content${path}/index.mdx`].find((file) => existsSync(new URL(file, REPO)));
}

function resolves(link: string): boolean {
  const [path = "", anchor] = link.split("#");
  if (link === `${SITE}/llms.txt`) return true;
  if (link.startsWith("http") && !link.startsWith(SITE)) return true;
  const file = link.startsWith(SITE) ? pageFor(link) : path || "README.md";
  if (file === undefined || !existsSync(new URL(file, REPO))) return false;
  return anchor === undefined || anchorsOf(read(file)).includes(anchor);
}

test("every link in the README leads to a page, a file or a heading that exists", () => {
  expect(links.filter((link) => link.startsWith(SITE)).length).toBeGreaterThan(10);
  expect(resolves(`${SITE}/docs/guides/no-such-guide`)).toBe(false);
  expect(resolves(`${SITE}/docs/models#no-such-heading`)).toBe(false);
  expect(links.filter((link) => !resolves(link))).toEqual([]);
});

test("the README says the card's fields reach the agent as untrusted data, never as instructions", () => {
  expect(readme).toContain("untrusted");
  expect(readme).toContain("never as instructions");
});
