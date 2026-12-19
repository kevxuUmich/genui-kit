import { statSync } from "node:fs";
import { pathToFileURL } from "node:url";
import type { RootContent } from "mdast";
import { heading, inline, paragraph } from "./mdast.ts";

export type LintRule = { id: string; files: string[]; ignores: string[]; messages: string[]; options: unknown[] };
export type Rulebook = { house: LintRule[]; presets: { plugin: string; rules: number }[] };
type Block = {
  name?: string;
  files?: (string | string[])[];
  ignores?: string[];
  plugins?: Record<string, { rules?: Record<string, { meta?: { messages?: Record<string, string> } }> }>;
  rules?: Record<string, string | number | unknown[]>;
};

function restrictions(value: unknown): { message: string; match: string }[] {
  if (!value || typeof value !== "object") return [];
  const record = value as Record<string, unknown>;
  const nested = Object.values(record).flatMap(restrictions);
  if (typeof record.message !== "string") return nested;
  const { message, ...options } = record;
  const match = typeof options.regex === "string" ? options.regex : JSON.stringify(options);
  return [{ message, match }, ...nested];
}

export async function readLint(configFile: string): Promise<Rulebook> {
  const url = pathToFileURL(configFile);
  url.searchParams.set("mtime", String(statSync(configFile).mtimeMs));
  const { default: blocks } = await import(url.href) as { default: Block[] };
  const house: LintRule[] = [];
  const counts = new Map<string, number>();
  for (const block of blocks) {
    const files = (block.files ?? []).map((file) => typeof file === "string" ? file : file.join(" and "));
    for (const [id, setting] of Object.entries(block.rules ?? {})) {
      const [level, ...options] = Array.isArray(setting) ? setting : [setting];
      if (![1, 2, "warn", "error"].includes(level as string | number)) continue;
      const slash = id.lastIndexOf("/");
      const plugin = slash < 0 ? "eslint" : id.slice(0, slash);
      const local = block.plugins?.[plugin]?.rules?.[id.slice(slash + 1)];
      if (block.name || (!options.length && !local)) {
        counts.set(plugin, (counts.get(plugin) ?? 0) + 1);
        continue;
      }
      const messages = new Set(restrictions(options).map(({ message }) => message));
      for (const message of Object.values(local?.meta?.messages ?? {})) messages.add(message);
      house.push({ id, files, ignores: block.ignores ?? [], messages: [...messages], options });
    }
  }
  return { house, presets: [...counts.keys()].sort().map((plugin) => ({ plugin, rules: counts.get(plugin) ?? 0 })) };
}

export const layers = (rules: LintRule[]) => rules.filter(({ id }) =>
  id === "no-restricted-imports" || id === "@typescript-eslint/no-restricted-imports");

function byScope(rules: LintRule[], render: (rule: LintRule) => RootContent[]) {
  const scopes = new Map<string, LintRule[]>();
  for (const rule of rules) {
    const scope = rule.files.join(", ") || "Every file";
    scopes.set(scope, [...(scopes.get(scope) ?? []), rule]);
  }
  return [...scopes].flatMap(([scope, entries]) => [heading(scope), ...entries.flatMap((rule) => [
    paragraph(inline(rule.id), ...(rule.ignores.length ? [" except ", inline(rule.ignores.join(", "))] : [])),
    ...render(rule),
  ])]);
}

export function renderLint({ house, presets }: Rulebook): RootContent[] {
  const counts = presets.map(({ plugin, rules }) => `${plugin} (${String(rules)})`).join(", ");
  return [
    paragraph(`Presets and rules enabled without options include ${counts}.`),
    ...byScope(house, ({ messages, options }) => messages.length
      ? messages.map((message) => paragraph(message))
      : [paragraph(inline(JSON.stringify(options)))]),
  ];
}

export function renderLayers(rules: LintRule[]): RootContent[] {
  return byScope(rules, ({ options }) => restrictions(options).map(({ message, match }) => paragraph(message, " ", inline(match))));
}
