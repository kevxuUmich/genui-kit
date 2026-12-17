import { useSyncExternalStore } from "react";

export const PANEL_FROM = 1024;

const media = () => (typeof window === "undefined" ? null : window.matchMedia(`(min-width: ${String(PANEL_FROM)}px)`));

function subscribe(listener: () => void): () => void {
  const query = media();
  query?.addEventListener("change", listener);
  return () => {
    query?.removeEventListener("change", listener);
  };
}

export const useWide = (): boolean => useSyncExternalStore(subscribe, () => media()?.matches ?? false, () => false);
