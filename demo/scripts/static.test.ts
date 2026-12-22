import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import vite from "../vite.config";

const demo = new URL("../", import.meta.url);

test("the static deployment serves only browser assets and blocks API requests", () => {
  const config: unknown = JSON.parse(readFileSync(new URL("static/wrangler.jsonc", demo), "utf8"));
  const build = vite({ command: "build", mode: "static" });
  const output = build.environments?.client?.build?.outDir;
  expect(output).toBe("dist/static");
  expect(config).not.toHaveProperty("main");
  expect(config).toHaveProperty("assets.directory", `../${String(output)}`);
  expect(build.publicDir).toBe("static/public");
  const headers = readFileSync(new URL(`${String(build.publicDir)}/_headers`, demo), "utf8");
  expect(headers).toMatch(/^\/\*\n\s+Content-Security-Policy: .*connect-src 'none';/u);
});
