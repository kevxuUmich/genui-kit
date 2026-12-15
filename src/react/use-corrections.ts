import { useEffect, useState } from "react";
import type { Correction, CorrectionStore } from "../core";

export function useCorrections(store: CorrectionStore): { list: Correction[]; remove: (text: string) => Promise<void> } {
  const [list, setList] = useState<Correction[]>([]);
  useEffect(() => {
    let live = true;
    store.list().then(
      (next) => {
        if (live) setList(next);
      },
      () => undefined,
    );
    return () => {
      live = false;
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
