import type { RootContent } from "mdast";
import { readChecks, renderChecks } from "./checks.ts";
import { layers, readLint, renderLayers, renderLint } from "./lint.ts";
import { repoFile } from "./repo.ts";

export type Generated = { nodes: RootContent[]; inputs: string[] };
export type Generator = (attributes: Record<string, string>) => Promise<Generated>;

const config = repoFile("eslint.config.mjs");
const workflow = repoFile(".github/workflows/checks.yml");
const manifest = repoFile("package.json");

export const GENERATORS: Record<string, Generator> = {
  "lint-rules": async () => ({ nodes: renderLint(await readLint(config)), inputs: [config] }),
  layers: async () => ({ nodes: renderLayers(layers((await readLint(config)).house)), inputs: [config] }),
  checks: () => Promise.resolve({ nodes: renderChecks(readChecks(workflow, manifest)), inputs: [workflow, manifest] }),
};
