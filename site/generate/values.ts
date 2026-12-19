import { createJiti } from "jiti";
import { repoFile } from "./repo.ts";

export async function readUsage() {
  const path = repoFile("src/cli/args.ts");
  return (await createJiti(path, { moduleCache: false }).import<{ USAGE: string }>(path)).USAGE;
}

export async function readThresholds() {
  const path = repoFile("src/core/thresholds.ts");
  const module = await createJiti(path, { moduleCache: false }).import<{ DEFAULT_THRESHOLDS: Record<string, number> }>(path);
  return module.DEFAULT_THRESHOLDS;
}
