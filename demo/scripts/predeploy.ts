import { readFileSync } from "node:fs";

const HOW = {
  "src/recordings/recordings.json": "record the answers with `npm run build && node --import jiti/register --env-file=demo/.dev.vars demo/scripts/record.ts`",
  "src/scenes/pace.json": "type the scenes' messages once at /pace.html under `npm run demo`",
};

for (const [path, how] of Object.entries(HOW)) {
  const { source } = JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url), "utf8")) as { source?: unknown };
  if (source === "recorded") continue;
  console.error(`demo/${path} is ${typeof source === "string" ? source : "unmarked"}, not recorded: ${how} before deploying.`);
  process.exitCode = 1;
}
