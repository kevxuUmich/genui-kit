import { AxeBuilder } from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const PAGES_TO_CHECK = ["/", "/docs", "/docs/route", "/docs/concepts/how-it-works", "/docs/reference/server", "/design-system", "/governance", "/governance/rules/lint-rules", "/governance/ui/design-doc"];

for (const colorScheme of ["light", "dark"] as const) {
  test(`axe finds nothing on each kind of page, ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    const problems: string[] = [];
    for (const path of PAGES_TO_CHECK) {
      await page.goto(path);
      const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
      problems.push(...violations.flatMap(({ id, nodes }) => nodes.map(({ target }) => `${path} ${id} ${JSON.stringify(target)}`)));
    }
    expect(problems).toEqual([]);
  });
}
