import { readFileSync } from "node:fs";
import process from "node:process";
import { fileURLToPath } from "node:url";
import config from "../stryker.config.mjs";

export function verifyMutations({ files }) {
  const errors = [];
  let tested = 0;
  for (const [source, { mutants }] of Object.entries(files)) {
    for (const { status, location } of mutants) {
      if (status === "RuntimeError" || status === "CompileError") errors.push(`${source}:${location.start.line} ${status}`);
      if (status === "Killed" || status === "Survived" || status === "Timeout") tested++;
    }
  }
  if (errors.length) throw new Error(`Resolve mutation errors before using the score.\n${errors.join("\n")}`);
  if (tested === 0) throw new Error("No mutations were tested. Check the configured source paths and test selection.");
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  verifyMutations(JSON.parse(readFileSync(config.jsonReporter.fileName, "utf8")));
}
