import { expect, type Page, type Request } from "@playwright/test";

const QUIET_MS = 500;

export async function openPage(page: Page, path: string) {
  const loading = new Set<Request>();
  let changed = Date.now();
  const start = (request: Request) => { loading.add(request); changed = Date.now(); };
  const end = (request: Request) => { loading.delete(request); changed = Date.now(); };
  page.on("request", start);
  page.on("requestfinished", end);
  page.on("requestfailed", end);
  await page.goto(path);
  await expect.poll(() => loading.size === 0 && Date.now() - changed >= QUIET_MS, { message: `${path} keeps loading`, intervals: [100], timeout: 15_000 }).toBe(true);
  page.off("request", start);
  page.off("requestfinished", end);
  page.off("requestfailed", end);
}
