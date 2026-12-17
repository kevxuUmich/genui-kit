import assert from "node:assert/strict";
import { createRequire } from "node:module";
import process from "node:process";

const require = createRequire(import.meta.url);
const [fixture, ...missing] = process.argv.slice(2);
for (const peer of missing) assert.throws(() => require.resolve(peer), { code: "MODULE_NOT_FOUND" });
await (await import(`./${fixture}.mjs`)).verify();
await require(`./${fixture}.cjs`).verify();
