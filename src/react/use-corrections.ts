import { useEffect, useRef, useState } from "react";
import type { Correction, CorrectionStore } from "../core";

export function useCorrections(store: CorrectionStore): { list: Correction[]; remove: (text: string) => Promise<void> } {
  const [snapshot, publish] = useState<{ store: CorrectionStore; list: Correction[] } | null>(null);
  const active = useRef<{ store: CorrectionStore; load: () => Promise<void> } | null>(null);
  useEffect(() => {
    let current: Promise<Correction[]> | null = null;
    const load = async () => {
      const read = store.list();
      current = read;
      const list = await read;
      if (current === read) publish({ store, list });
    };
    active.current = { store, load };
    const refresh = () => { void load().catch(() => undefined); };
    refresh();
    const unsubscribe = store.subscribe?.(refresh);
    return () => {
      current = null;
      active.current = null;
      unsubscribe?.();
    };
  }, [store]);
  return {
    list: snapshot?.store === store ? snapshot.list : [],
    remove: async (text) => {
      const session = active.current;
      if (session?.store !== store) return;
      await store.remove(text);
      if (active.current === session) await session.load();
    },
  };
}
