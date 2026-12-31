import { keepCorrection, normalise, type Correction, type CorrectionStore } from "../core";

export function browserStorage(): Storage | undefined {
  try {
    return typeof window === "undefined" ? undefined : window.localStorage;
  } catch {
    return undefined;
  }
}

const isCorrection = (value: unknown): value is Correction =>
  typeof value === "object" &&
  value !== null &&
  "text" in value &&
  typeof value.text === "string" &&
  "action" in value &&
  typeof value.action === "string" &&
  "savedAt" in value &&
  typeof value.savedAt === "number";

const listeners = new Map<string, Set<() => void>>();

function changed(name: string): void {
  for (const listener of [...(listeners.get(name) ?? [])]) listener();
}

export function localCorrections(who: { org: string; user: string }, storage?: Storage): CorrectionStore {
  const name = who.org.includes(":") || who.user.includes(":")
    ? `genui:corrections/${JSON.stringify([who.org, who.user])}`
    : `genui:corrections:${who.org}:${who.user}`;
  const place = () => storage ?? browserStorage();
  const read = (): Correction[] => {
    try {
      const value: unknown = JSON.parse(place()?.getItem(name) ?? "[]");
      return Array.isArray(value) ? value.filter(isCorrection) : [];
    } catch {
      return [];
    }
  };
  const write = (list: Correction[]): boolean => {
    try {
      place()?.setItem(name, JSON.stringify(list));
      return true;
    } catch {
      return false;
    }
  };
  return {
    list: () => Promise.resolve(read()),
    save: (text, action) => {
      write(keepCorrection(read(), text, action, Date.now()));
      changed(name);
      return Promise.resolve();
    },
    remove: (text) => {
      const key = normalise(text);
      write(read().filter((correction) => correction.text !== key));
      changed(name);
      return Promise.resolve();
    },
    subscribe: (listener) => {
      const named = listeners.get(name) ?? new Set();
      listeners.set(name, named.add(listener));
      return () => {
        named.delete(listener);
        if (named.size === 0) listeners.delete(name);
      };
    },
  };
}
