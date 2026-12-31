import { browserStorage } from "./local-store";

const NAME = "genui:drawings";
const KEPT = 40;
const KIT = "kit-1";
type Saved = [key: string, text: string][];

function read(): Saved {
  try {
    const value: unknown = JSON.parse(browserStorage()?.getItem(NAME) ?? "[]");
    return Array.isArray(value) ? value.filter((entry): entry is Saved[number] => Array.isArray(entry) && entry.length === 2 && entry.every((part) => typeof part === "string")) : [];
  } catch {
    return [];
  }
}

export const savedText = (key: string): string | null => read().find(([name]) => name === `${KIT}:${key}`)?.[1] ?? null;

export function saveText(key: string, text: string): void {
  const own = `${KIT}:${key}`;
  try {
    browserStorage()?.setItem(NAME, JSON.stringify([[own, text], ...read().filter(([name]) => name !== own)].slice(0, KEPT)));
  } catch {
    return;
  }
}
