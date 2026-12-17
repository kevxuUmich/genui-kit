import { useEffect, useState } from "react";
import type { Correction, CorrectionStore } from "../core";

export function useCorrections(store: CorrectionStore): { list: Correction[]; remove: (text: string) => Promise<void> } {
  const [list, setList] = useState<Correction[]>([]);
  useEffect(() => {
    let live = true;
    let asked = 0;
    const read = () => {
      const turn = (asked += 1);
      store.list().then(
        (next) => {
          if (live && turn === asked) setList(next);
        },
        () => undefined,
      );
    };
    read();
    const unsubscribe = store.subscribe?.(read);
    return () => {
      live = false;
      unsubscribe?.();
    };
  }, [store]);
  return {
    list,
    remove: async (text) => {
      await store.remove(text);
      setList(await store.list());
    },
  };
}
