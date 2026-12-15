import { useEffect } from "react";
import { canonicalJson, contextQueryOf, type ActionSpec, type Card, type ComposerEvent, type JsonValue } from "../core";
import type { Transport } from "./transport";
import { useLatest } from "./use-latest";

export function useCardContext(
  card: Card | null,
  action: ActionSpec | undefined,
  transport: Transport,
  dispatch: (event: ComposerEvent) => void,
  messageId: string,
): void {
  const latest = useLatest({ transport, dispatch, messageId });
  const active = card !== null && card.stage !== "running" && card.stage !== "done";
  const name = active ? card.action : null;
  const queryKey = active ? canonicalJson(contextQueryOf(action, card.fields)) : null;
  useEffect(() => {
    if (name === null || queryKey === null) return;
    const query = JSON.parse(queryKey) as JsonValue;
    const controller = new AbortController();
    const live = latest.current;
    live.dispatch({ type: "contextAsked", query });
    live.transport.context({ action: name, query }, { signal: controller.signal, messageId: live.messageId }).then(
      (answer) => {
        if (!controller.signal.aborted) live.dispatch({ type: "contextAnswered", query, answer });
      },
      () => {
        if (!controller.signal.aborted) live.dispatch({ type: "contextFailed", query });
      },
    );
    return () => {
      controller.abort();
    };
  }, [name, queryKey, latest]);
}
