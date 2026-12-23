import { useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";

function onPage(update: () => void): () => void {
  window.addEventListener("hashchange", update);
  return () => { window.removeEventListener("hashchange", update); };
}

const page = (start: string) => {
  const hash = window.location.hash || start;
  return hash === "#chat" || hash === "#decisions" || hash === "#done" ? hash : "#home";
};

export function useWorkspace(start = "#home") {
  const current = useSyncExternalStore(onPage, () => page(start));
  const arrived = useRef<(() => void) | null>(null);
  useLayoutEffect(() => {
    if (current === "#chat" || current === "#home") window.scrollTo(0, 0);
    else document.querySelector(current)?.scrollIntoView();
    arrived.current?.();
    arrived.current = null;
  }, [current]);
  const openChat = (then: () => void) => {
    arrived.current = then;
    window.location.hash = "chat";
  };
  return { current, chat: current === "#chat", openChat };
}

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function usePreference<T extends string>(key: string, parse: (saved: string | null) => T) {
  const [choice, select] = useState(() => parse(read(key)));
  const choose = (value: T) => {
    select(value);
    try {
      if (value) localStorage.setItem(key, value);
      else localStorage.removeItem(key);
    } catch {
      return;
    }
  };
  return [choice, choose] as const;
}

const darkMode = () => window.matchMedia("(prefers-color-scheme: dark)");

function onSchemeChange(update: () => void): () => void {
  const query = darkMode();
  query.addEventListener("change", update);
  return () => { query.removeEventListener("change", update); };
}

export function useProfile() {
  const systemDark = useSyncExternalStore(onSchemeChange, () => darkMode().matches);
  const [theme, setTheme] = usePreference("genui-kit.theme", (value) => value === "Light" || value === "Dark" ? value : "System");
  const [profile, setProfile] = usePreference("genui-kit.profile", (value) => value?.trim().slice(0, 32) ?? "");
  useLayoutEffect(() => {
    document.documentElement.style.colorScheme = theme === "System" ? "" : theme.toLowerCase();
  }, [theme]);
  const dark = theme === "System" ? systemDark : theme === "Dark";
  return { theme, setTheme, profile, setProfile, dark };
}

export type Profile = ReturnType<typeof useProfile>;
