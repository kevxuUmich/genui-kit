import { createJiti } from "jiti";
import { repoFile } from "./repo.ts";

export async function readUsage() {
  const path = repoFile("src/cli/args.ts");
  return (await createJiti(path, { moduleCache: false }).import<{ USAGE: string }>(path)).USAGE;
}
