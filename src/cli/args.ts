import { parseArgs } from "node:util";
import type { EvalOptions } from "./eval";
import { messageOf } from "./load";

export const USAGE = "Usage: genui eval [--config genui.config.ts] [--cases <file>] [--online [--provider typesafe|gemini]] [--min-margin 0.15] [--fill <file>]";
const PROVIDERS = ["typesafe", "gemini"] as const;
export type Provider = (typeof PROVIDERS)[number];
export type Command = { run: EvalOptions } | { print: string; code: 0 | 2 };

const OPTIONS = {
  config: { type: "string", default: "genui.config.ts" },
  cases: { type: "string" },
  online: { type: "boolean", default: false },
  provider: { type: "string" },
  "min-margin": { type: "string", default: "0.15" },
  fill: { type: "string" },
  help: { type: "boolean", short: "h", default: false },
} as const;

const parsed = (argv: string[]) => parseArgs({ args: argv, options: OPTIONS, allowPositionals: true });
const mistake = (why: string): Command => ({ print: `${why}\n${USAGE}`, code: 2 });
const isProvider = (name: string): name is Provider => (PROVIDERS as readonly string[]).includes(name);

export function readArgs(argv: string[]): Command {
  let result: ReturnType<typeof parsed>;
  try {
    result = parsed(argv);
  } catch (error) {
    return mistake(messageOf(error));
  }
  const { values, positionals } = result;
  if (values.help) return { print: USAGE, code: 0 };
  if (positionals.length !== 1 || positionals[0] !== "eval") return mistake("genui runs one command, eval.");
  const margin = values["min-margin"].trim();
  const minMargin = Number(margin);
  if (margin === "" || !(minMargin >= 0 && minMargin <= 1)) return mistake("--min-margin takes a number from 0 to 1.");
  const { provider } = values;
  if (provider !== undefined && !isProvider(provider)) return mistake(`--provider is one of ${PROVIDERS.join(", ")}.`);
  if (provider !== undefined && !values.online) return mistake("--provider picks the decision model --online asks: add --online.");
  return {
    run: {
      config: values.config,
      online: values.online,
      minMargin,
      ...(provider === undefined ? {} : { provider }),
      ...(values.cases === undefined ? {} : { cases: values.cases }),
      ...(values.fill === undefined ? {} : { fill: values.fill }),
    },
  };
}
