import { expect, test } from "@playwright/test";
import { AREAS, builtFiles, builtPages } from "./built";

test("llms.txt answers, and so does every file it links to", async ({ request }) => {
  const index = await request.get("/llms.txt");
  expect(index.status()).toBe(200);
  const linked = [...(await index.text()).matchAll(/\]\((\/[^)\s]*)\)/gu)].map(([, path]) => path ?? "");
  expect(linked).not.toEqual([]);
  for (const path of linked) expect((await request.get(path)).status(), path).toBe(200);
});

test("the build writes an llms-full.txt for the whole site and one for each area", () => {
  expect(builtFiles()).toEqual(expect.arrayContaining(["llms-full.txt", ...AREAS.map((area) => `llms.mdx${area}/llms-full.txt`)]));
});

test("every page's Markdown answers and opens with its title", async ({ request }) => {
  for (const page of builtPages()) {
    const response = await request.get(`/llms.mdx${page}.md`);
    expect(response.status(), page).toBe(200);
    expect(await response.text(), page).toMatch(/^# /u);
  }
});
