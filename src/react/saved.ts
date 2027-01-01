import { browserStorage } from "./local-store";

const NAME = "genui:drawings:v2";
const KEPT = 40;
export function discardLegacy(): void {
  try {
    browserStorage()?.removeItem("genui:drawings");
  } catch {
    return;
  }
}

type Saved = [key: string, text: string][];

function read(): Saved {
  try {
    const value: unknown = JSON.parse(browserStorage()?.getItem(NAME) ?? "[]");
    return Array.isArray(value) ? value.filter((entry): entry is Saved[number] => Array.isArray(entry) && entry.length === 2 && entry.every((part) => typeof part === "string")) : [];
  } catch {
    return [];
  }
}

export const savedText = (key: string): string | null => read().find(([name]) => name === key)?.[1] ?? null;

export function saveText(key: string, text: string): void {
  try {
    browserStorage()?.setItem(NAME, JSON.stringify([[key, text], ...read().filter(([name]) => name !== key)].slice(0, KEPT)));
  } catch {
    return;
  }
}
