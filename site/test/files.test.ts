import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";

const SHOWN = {
  "governance/rules/agent-rules.mdx": "AGENTS.md",
  "governance/ui/design-doc.mdx": "docs/design.md",
  "governance/checks/verify-a-checkout.mdx": "docs/verification.md",
  "docs/guides/add-a-look-alike.mdx": "docs/add-a-look-alike.md",
  "docs/guides/retry-an-action.mdx": "docs/idempotency.md",
};

const CONTENT = new URL("../content/", import.meta.url);
const REPO = new URL("../../", import.meta.url);
const read = (url: URL) => readFileSync(url, "utf8");
const outsideFences = (text: string) => text.split(/^```[\s\S]*?^```/mu).join("\n");

test.each(Object.entries(SHOWN))("%s shows %s whole, by including it, and names it as its file", (page, file) => {
  const [, frontmatter = "", body = ""] = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/u.exec(read(new URL(page, CONTENT))) ?? [];
  expect(frontmatter).toMatch(new RegExp(`^file: ${file}$`, "mu"));
  const [, included = ""] = /^<include>([^<]+)<\/include>\s*$/u.exec(body.trim()) ?? [];
  expect(fileURLToPath(new URL(included, new URL(page, CONTENT)))).toBe(fileURLToPath(new URL(file, REPO)));
});

test.each(Object.values(SHOWN))("%s stays plain Markdown that reads the same on GitHub and npm", (file) => {
  expect(outsideFences(read(new URL(file, REPO)))).not.toMatch(/^(<include|<Generated|import |export )/mu);
});
