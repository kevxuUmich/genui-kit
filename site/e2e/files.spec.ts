import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { repoFile } from "../generate/repo";

const pages = [
  ["governance/rules/agent-rules", "Agent rules", "AGENTS.md"],
  ["governance/ui/design-doc", "The design doc", "docs/design.md"],
  ["governance/checks/verify-a-checkout", "Verify a checkout", "docs/verification.md"],
  ["docs/guides/add-a-look-alike", "Add a look-alike", "docs/add-a-look-alike.md"],
  ["docs/guides/retry-an-action", "Retry an action safely", "docs/idempotency.md"],
] as const;

for (const [path, title, source] of pages) {
  test(`${title} shows the source under one title with working anchors`, async ({ page, request }) => {
    const content = readFileSync(repoFile(source), "utf8");
    const section = /^## (.+)$/mu.exec(content)?.[1];
    if (!section) throw new Error(`No section in ${source}`);
    const slug = section.toLowerCase().replaceAll(" ", "-");
    await page.goto(`/${path}#${slug}`);
    await expect(page.locator("h1")).toHaveText([title]);
    await expect(page.getByRole("heading", { name: section, level: 2 }).first()).toBeInViewport();
    const example = content.split(/^```[^\n]*$/mu).filter((_, index) => index % 2).join("\n").split("\n").find((line) => /[<{]/u.test(line));
    if (example) await expect(page.locator("#nd-page")).toContainText(example.trim());
    const markdown = await (await request.get(`/llms.mdx/${path}.md`)).text();
    expect(markdown.match(/^# .+$/gmu)).toEqual([`# ${title} (/${path})`]);
    expect(markdown).toContain(section);
  });
}
