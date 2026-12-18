import { readFile } from "node:fs/promises";
import { createJiti } from "jiti";
import * as z from "zod";
import { normalise, words, type GenuiConfig } from "../core";
import { ConfigError, validateConfig } from "../server";

export class CannotRun extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CannotRun";
  }
}

export type Case = { text: string; expect: string };

export const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

export async function importOr<M>(load: () => Promise<M>, hint: string): Promise<M> {
  try {
    return await load();
  } catch (error) {
    throw new CannotRun(`${hint}\n${messageOf(error)}`);
  }
}

export async function loadConfig(path: string): Promise<GenuiConfig> {
  let module: Record<string, unknown>;
  try {
    module = await createJiti(path).import<Record<string, unknown>>(path);
  } catch (error) {
    throw new CannotRun(`Could not load the config at ${path}: ${messageOf(error)}`);
  }
  const config = (module["config"] ?? module["default"]) as GenuiConfig | undefined;
  if (config === undefined) throw new CannotRun(`${path} exports no config: export it as the default, from defineConfig.`);
  try {
    validateConfig(config);
  } catch (error) {
    if (!(error instanceof ConfigError)) throw error;
    throw new CannotRun([`The config at ${path} is refused:`, ...error.problems.map((problem) => `  - ${problem}`)].join("\n"));
  }
  return config;
}

export async function readJson<S extends z.ZodType>(path: string, schema: S, hint: string): Promise<z.output<S>> {
  let value: unknown;
  try {
    value = JSON.parse(await readFile(path, "utf8"));
  } catch (error) {
    throw new CannotRun(`Could not read ${path}: ${messageOf(error)}\n${hint}`);
  }
  const parsed = schema.safeParse(value);
  if (!parsed.success) throw new CannotRun(`${path} is not in the expected shape:\n${z.prettifyError(parsed.error)}\n${hint}`);
  return parsed.data;
}

export function pinCases(config: GenuiConfig): Case[] {
  return Object.entries(config.actions).flatMap(([action, spec]) =>
    (spec.pins ?? []).flatMap((pin) => {
      const pinned = new Set(words(pin));
      const followed = spec.examples
        .map((example) => words(example).filter((word) => !pinned.has(word)))
        .filter((rest) => rest.length > 0)
        .map((rest) => `${pin} ${rest.join(" ")}`);
      return [pin, ...new Set(followed)].map((text) => ({ text, expect: action }));
    }),
  );
}

const cases = z.array(z.strictObject({ text: z.string().trim().min(1), expect: z.string() })).min(1);

export async function readCases(path: string, config: GenuiConfig): Promise<Case[]> {
  const list = await readJson(path, cases, 'Write phrasings the config has never seen there, as [{ "text": "...", "expect": "<action or none>" }], or pass --cases.');
  const examples = new Map(Object.entries(config.actions).flatMap(([action, spec]) => spec.examples.map((example) => [normalise(example), action] as const)));
  const pins = new Set(pinCases(config).map(({ text }) => normalise(text)));
  const seen = new Set<string>();
  for (const { text, expect } of list) {
    if (expect !== "none" && !Object.hasOwn(config.actions, expect)) {
      throw new CannotRun(`"${text}" in ${path} expects "${expect}", which is neither an action in the config nor "none".`);
    }
    const key = normalise(text);
    if (pins.has(key)) throw new CannotRun(`"${text}" in ${path} is already tested as a pin. Use a held-out phrasing.`);
    if (seen.has(key)) throw new CannotRun(`"${text}" appears twice in ${path}. Keep one case per held-out phrasing.`);
    seen.add(key);
    const owner = examples.get(key);
    if (owner !== undefined) throw new CannotRun(`"${text}" in ${path} is one of ${owner}'s examples, so it is not held out: write a phrasing the config has never seen.`);
  }
  return list;
}
