import { useEffect } from "react";
import { canonicalJson, contextQueryOf, type ActionSpec, type Card, type ComposerEvent, type JsonValue } from "../core";
import type { OnError, Transport } from "./transport";
import { useLatest } from "./use-latest";

export function useCardContext(
  card: Card | null,
  action: ActionSpec | undefined,
  transport: Transport,
  dispatch: (event: ComposerEvent) => void,
  messageId: string,
  timeZone: string,
  onError?: OnError,
): void {
  const latest = useLatest({ transport, dispatch, messageId, timeZone, onError });
  const active = card !== null && card.stage !== "running" && card.stage !== "done";
  const name = active ? card.action : null;
  const queryKey = active ? canonicalJson(contextQueryOf(action, card.fields)) : null;
  useEffect(() => {
    if (name === null || queryKey === null) return;
    const query = JSON.parse(queryKey) as JsonValue;
    const controller = new AbortController();
    const live = latest.current;
    const land = (event: ComposerEvent) => {
      if (!controller.signal.aborted) latest.current.dispatch(event);
    };
    live.dispatch({ type: "contextAsked", query });
    live.transport.context({ action: name, query }, { signal: controller.signal, messageId: live.messageId, timeZone: live.timeZone }).then(
      (answer) => { land({ type: "contextAnswered", query, answer }); },
      (error: unknown) => {
        if (!controller.signal.aborted) latest.current.onError?.("context", error);
        land({ type: "contextFailed", query });
      },
    );
    return () => {
      controller.abort();
    };
  }, [name, queryKey, latest]);
}
