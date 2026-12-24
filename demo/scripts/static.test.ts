import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import vite from "../vite.config";

const demo = new URL("../", import.meta.url);
const wrangler = (path: string): unknown => JSON.parse(readFileSync(new URL(path, demo), "utf8"));

test("the static deployment serves only browser assets and blocks API requests", () => {
  const config = wrangler("static/wrangler.jsonc");
  const build = vite({ command: "build", mode: "static" });
  const output = build.environments?.client?.build?.outDir;
  expect(output).toBe("dist/static");
  expect(config).not.toHaveProperty("main");
  expect(config).toHaveProperty("assets.directory", `../${String(output)}`);
  expect(build.publicDir).toBe("static/public");
  const headers = readFileSync(new URL(`${String(build.publicDir)}/_headers`, demo), "utf8");
  expect(headers).toMatch(/^\/\*\n\s+Content-Security-Policy: .*connect-src 'none';/u);
});

test("the static and the full demo deploy under one name to one domain", () => {
  const { name, routes } = wrangler("wrangler.jsonc") as { name: unknown; routes: unknown };
  expect(routes).toEqual([{ pattern: "demo.genuikit.dev", custom_domain: true }]);
  expect(wrangler("static/wrangler.jsonc")).toMatchObject({ name, routes });
});
