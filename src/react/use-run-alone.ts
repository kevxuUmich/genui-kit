import { useEffect } from "react";
import type { Card } from "../core";
import { useLatest } from "./use-latest";

export function useRunAlone(ready: Card | null, run: () => void): void {
  const latest = useLatest(run);
  useEffect(() => {
    if (ready) latest.current();
  }, [ready, latest]);
}
