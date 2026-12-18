import { readFileSync } from "node:fs";
import type { RootContent } from "mdast";
import { parse } from "yaml";
import { code, heading, inline, list, paragraph } from "./mdast.ts";

export type Check = { job: string; name: string; run: string; script?: string };
type Workflow = { jobs: Record<string, { steps: { name?: string; run?: string }[] }> };

export function readChecks(workflowFile: string, manifestFile: string): Check[] {
  const { jobs } = parse(readFileSync(workflowFile, "utf8")) as Workflow;
  const { scripts } = JSON.parse(readFileSync(manifestFile, "utf8")) as { scripts: Record<string, string> };
  return Object.entries(jobs).flatMap(([job, { steps }]) => steps.flatMap((step): Check[] => {
    const run = step.run?.trim();
    if (!run) return [];
    const key = run === "npm test" ? "test" : /^npm run ([\w:-]+)(?: -- .*)?$/u.exec(run)?.[1];
    const check = { job, name: step.name ?? run, run };
    if (!key) return [check];
    const script = scripts[key];
    if (!script) throw new Error(`Unknown npm script ${key} in ${job}`);
    return [{ ...check, script }];
  }));
}

export function renderChecks(checks: Check[]): RootContent[] {
  return [...new Set(checks.map(({ job }) => job))].flatMap((job) => [
    heading(job),
    list(checks.filter((check) => check.job === job).map(({ name, run, script }) => [
      paragraph(name),
      run.includes("\n") ? code(run) : paragraph(inline(run)),
      ...(script ? [paragraph("Runs ", inline(script))] : []),
    ]), true),
  ]);
}
