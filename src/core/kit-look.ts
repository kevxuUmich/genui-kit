import { isJsonObject, type JsonObject, type JsonValue } from "./json";

export type KitLook = {
  background: string;
  field: string;
  text: string;
  quiet: string;
  line: string;
  accent: string;
  font: string;
  radius: number;
  gap: number;
  titleSize: number;
  titleWeight: number;
  labels: "above" | "beside" | "inside";
  capitals: boolean;
  chosen: "outline" | "fill" | "tint";
  radios: boolean;
  options: "stack" | "grid";
  tabStyle: "underline" | "pill";
};
export type KitColors = Record<"ground" | "field" | "text" | "quiet" | "line" | "accent" | "onAccent" | "tint" | "onTint" | "quietOnTint" | "onField" | "quietOnField" | "mark", string> & { dark: boolean };

const BLACK = "#000000";
const WHITE = "#ffffff";
const CLEAR = 4.8;
const CLEARER = 7;
const DARK = 0.18;
const FONTS = {
  sans: "system-ui, -apple-system, 'Segoe UI', 'Helvetica Neue', Arial, sans-serif",
  serif: "Georgia, 'Times New Roman', serif",
  rounded: "ui-rounded, 'SF Pro Rounded', system-ui, sans-serif",
  mono: "ui-monospace, Menlo, Consolas, monospace",
};

const channels = (color: string) => [1, 3, 5].map((start) => parseInt(color.slice(start, start + 2), 16));

function light(color: string): number {
  const [red = 0, green = 0, blue = 0] = channels(color).map((channel) => channel / 255).map((value) => (value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

export function ratio(one: string, other: string): number {
  const [low = 0, high = 0] = [light(one), light(other)].sort((a, b) => a - b);
  return (high + 0.05) / (low + 0.05);
}

function mix(from: string, to: string, share: number): string {
  const end = channels(to);
  return `#${channels(from).map((channel, index) => Math.round(channel + ((end[index] ?? 0) - channel) * share).toString(16).padStart(2, "0")).join("")}`;
}

function readable(ink: string, ground: string, need = CLEAR): string {
  const end = light(ground) < DARK ? WHITE : BLACK;
  for (let step = 0; step < 20; step += 1) {
    const color = mix(ink, end, step / 20);
    if (ratio(color, ground) >= need) return color;
  }
  return end;
}

const LONG = /^#[0-9a-f]{6}$/u;
const SHORT = /^#[0-9a-f]{3}$/u;

function hex(value: JsonValue | undefined): string | undefined {
  const color = typeof value === "string" ? value.trim().toLowerCase() : "";
  return LONG.test(color) ? color : SHORT.test(color) ? color.replace(/[0-9a-f]/gu, "$&$&") : undefined;
}

export const within = (value: JsonValue | undefined, low: number, high: number, usual: number) => (typeof value === "number" ? Math.min(high, Math.max(low, value)) : usual);

export function kitLook(style: JsonValue | undefined, own: { [Name in keyof KitLook]?: KitLook[Name] | undefined }): KitLook {
  const asked = isJsonObject(style) ? style : {};
  const mine = Object.fromEntries(Object.entries(own).filter(([, value]) => value !== undefined)) as JsonObject;
  const set: JsonObject = { ...asked, ...mine };
  const color = (name: string, usual: string) => hex(mine[name]) ?? hex(asked[name]) ?? usual;
  const pick = <T extends string>(name: string, first: T, ...others: T[]): T => [first, ...others].find((option) => option === set[name]) ?? first;
  const background = color("background", WHITE);
  const text = color("text", readable("#111111", background));
  return {
    background,
    field: color("field", background),
    text,
    quiet: color("quiet", mix(text, background, 0.4)),
    line: color("line", mix(background, text, 0.15)),
    accent: color("accent", text),
    font: own.font === undefined ? FONTS[pick("font", "sans", "serif", "rounded", "mono")] : Object.entries(FONTS).find(([name]) => name === own.font)?.[1] ?? own.font,
    radius: within(set["radius"], 0, 28, 10),
    gap: within(set["gap"], 8, 24, 14),
    titleSize: within(set["titleSize"], 16, 32, 22),
    titleWeight: within(set["titleWeight"], 400, 800, 700),
    labels: pick("labels", "above", "beside", "inside"),
    capitals: set["capitals"] === true,
    chosen: pick("chosen", "outline", "fill", "tint"),
    radios: set["radios"] === true,
    options: pick("options", "stack", "grid"),
    tabStyle: pick("tabStyle", "underline", "pill"),
  };
}

export function kitColors({ background: ground, field, text, quiet, line, accent }: KitLook): KitColors {
  const ink = readable(text, ground, CLEARER);
  const tint = mix(ground, accent, 0.12);
  return {
    ground,
    field,
    text: ink,
    quiet: readable(quiet, ground),
    line: ratio(line, ground) < 1.15 ? mix(ground, ink, 0.15) : line,
    accent,
    onAccent: ratio(WHITE, accent) >= 4.5 ? WHITE : BLACK,
    tint,
    onTint: readable(text, tint, CLEARER),
    quietOnTint: readable(quiet, tint),
    onField: readable(text, field, CLEARER),
    quietOnField: readable(quiet, field),
    mark: readable(accent, ground),
    dark: light(ground) < DARK,
  };
}
