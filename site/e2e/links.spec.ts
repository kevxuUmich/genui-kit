import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { builtFiles, CLIENT } from "./built";

const urlOf = (file: string) => (file === "index.html" ? "/" : file.endsWith("/index.html") ? `/${file.slice(0, -"/index.html".length)}` : `/${file}`);
const internal = (href: string) => href.startsWith("#") || (href.startsWith("/") && !href.startsWith("//"));

test("every internal link and anchor in the built site lands on a page or file the build wrote, and on an id that page has", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium");
  const files = new Set(builtFiles().filter((file) => statSync(join(CLIENT, file)).isFile()));
  const ids = new Map<string, Set<string>>();
  const links: { from: string; href: string }[] = [];
  for (const file of [...files].filter((name) => name.endsWith(".html"))) {
    const found = await page.evaluate((html) => {
      const doc = new DOMParser().parseFromString(html, "text/html");
      return {
        ids: [...doc.querySelectorAll("[id]")].map((node) => node.id),
        hrefs: [...doc.querySelectorAll("[href]")].map((node) => node.getAttribute("href") ?? ""),
      };
    }, readFileSync(join(CLIENT, file), "utf8"));
    ids.set(urlOf(file), new Set(found.ids));
    links.push(...found.hrefs.filter(internal).map((href) => ({ from: urlOf(file), href })));
  }
  const broken = links.filter(({ from, href }) => {
    const target = new URL(href, `http://site${from}`);
    const path = decodeURI(target.pathname);
    const fragment = decodeURIComponent(target.hash.slice(1));
    if (!ids.has(path) && !files.has(path.slice(1))) return true;
    return fragment !== "" && !(ids.get(path)?.has(fragment) ?? false);
  });
  expect(broken.map(({ from, href }) => `${from} links ${href}`)).toEqual([]);
});
