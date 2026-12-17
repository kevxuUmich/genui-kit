import process from "node:process";
import { bundles } from "./bundles.mjs";
import { assess } from "./limits.mjs";
import { timings } from "./timings.mjs";

const results = [...await bundles(), ...await timings()];
for (const { name, actual, median, limit, unit } of results) {
  const value = median === undefined ? String(actual) : `median ${median.toFixed(3)} ms, p95 ${actual.toFixed(3)}`;
  process.stdout.write(`${name.padEnd(40)} ${value} ${unit} (limit ${limit})\n`);
}

const errors = assess(results);
if (errors.length) {
  process.stderr.write(`${errors.join("\n")}\nInspect the regression before revising any budget.\n`);
  process.exitCode = 1;
}
