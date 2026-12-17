import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, expect, test } from "vitest";

const SCRIPT = fileURLToPath(new URL("predeploy.ts", import.meta.url));
const roots: string[] = [];

afterAll(() => {
  for (const root of roots) rmSync(root, { recursive: true, force: true });
});

function predeploy(recordings: string, pace: string) {
  const root = mkdtempSync(join(tmpdir(), "predeploy-"));
  roots.push(root);
  for (const folder of ["scripts", "src/recordings", "src/scenes"]) mkdirSync(join(root, folder), { recursive: true });
  writeFileSync(join(root, "package.json"), JSON.stringify({ type: "module" }));
  copyFileSync(SCRIPT, join(root, "scripts/predeploy.ts"));
  writeFileSync(join(root, "src/recordings/recordings.json"), JSON.stringify({ source: recordings, answers: {} }));
  writeFileSync(join(root, "src/scenes/pace.json"), JSON.stringify({ source: pace, messages: {} }));
  return spawnSync(process.execPath, [join(root, "scripts/predeploy.ts")], { encoding: "utf8" });
}

test("predeploy refuses seeded recordings or pace", () => {
  const recordings = predeploy("seeded", "recorded");
  expect(recordings.status).toBe(1);
  expect(recordings.stderr).toContain("recordings.json");
  expect(recordings.stderr).not.toContain("pace.json");
  const pace = predeploy("recorded", "seeded");
  expect(pace.status).toBe(1);
  expect(pace.stderr).toContain("pace.json");
  const ready = predeploy("recorded", "recorded");
  expect({ status: ready.status, stderr: ready.stderr }).toEqual({ status: 0, stderr: "" });
});
