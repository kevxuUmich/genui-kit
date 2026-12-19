import { design } from "./design.ts";
import { reference } from "./api.ts";
import { code, inline, table, text } from "./mdast.ts";
import { readThresholds, readUsage } from "./values.ts";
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
  design,
  thresholds: async () => ({
    nodes: [table([[text("Threshold"), text("Default")], ...Object.entries(await readThresholds()).map(([name, value]) => [inline(name), text(String(value))])])],
    inputs: [repoFile("src/core/thresholds.ts")],
  }),
  api: ({ entry = "", export: name = "" }) => {
    const { entries, inputs } = reference(entry);
    const item = entries.find((api) => api.name === name);
    if (!item) throw new Error(`Unknown export ${name} in ${entry}`);
    return Promise.resolve({ nodes: [code(item.declaration, "ts")], inputs });
  },
  "cli-usage": async () => ({ nodes: [code(await readUsage(), "text")], inputs: [repoFile("src/cli/args.ts")] }),
  "lint-rules": async () => ({ nodes: renderLint(await readLint(config)), inputs: [config] }),
  layers: async () => ({ nodes: renderLayers(layers((await readLint(config)).house)), inputs: [config] }),
  checks: () => Promise.resolve({ nodes: renderChecks(readChecks(workflow, manifest)), inputs: [workflow, manifest] }),
};
