import { useEffect, type RefObject } from "react";
import { fillWanted, type ComposerEvent, type ComposerState, type GenuiConfig } from "../core";
import type { OnError, Transport } from "./transport";
import { useLatest } from "./use-latest";

const FILL_MS = 400;

type FillOptions = {
  state: ComposerState;
  config: GenuiConfig;
  transport: Transport;
  dispatch: (event: ComposerEvent) => void;
  messageId: string;
  timeZone: string;
  lastKey: RefObject<number>;
  enabled: boolean;
  onError?: OnError | undefined;
};
type Live = Pick<FillOptions, "transport" | "dispatch" | "messageId" | "timeZone" | "lastKey" | "onError">;

async function stream(o: Live, text: string, action: string, signal: AbortSignal): Promise<void> {
  const cut = () => {
    if (!signal.aborted) o.dispatch({ type: "fillCut", text, action });
  };
  try {
    for await (const line of o.transport.fill({ text, action }, { signal, messageId: o.messageId, timeZone: o.timeZone })) {
      if (signal.aborted) return;
      o.dispatch({ type: "fillLine", text, action, line });
    }
    cut();
  } catch (error) {
    if (!signal.aborted) o.onError?.("fill", error);
    cut();
  }
}

export function useFill(o: FillOptions): void {
  const latest = useLatest<Live>(o);
  const wanted = o.enabled ? fillWanted(o.state, o.config) : null;
  const card = o.enabled && !o.state.dismissed ? o.state.card : null;
  const live = card?.fill?.status === "filling" && card.stage !== "running" && card.stage !== "done" ? card : null;
  const [wantText, wantAction, wantNow] = [wanted?.text, wanted?.action, wanted?.now];
  const [runText, runAction] = [live?.fill?.text, live?.action];
  useEffect(() => {
    if (wantText === undefined || wantAction === undefined) return;
    const { dispatch, lastKey } = latest.current;
    const delay = wantNow === true ? 0 : Math.max(0, FILL_MS - (Date.now() - lastKey.current));
    const timer = setTimeout(() => {
      dispatch({ type: "fillStarted", text: wantText, action: wantAction });
    }, delay);
    return () => {
      clearTimeout(timer);
    };
  }, [wantText, wantAction, wantNow, latest]);
  useEffect(() => {
    if (runText === undefined || runAction === undefined) return;
    const controller = new AbortController();
    void stream(latest.current, runText, runAction, controller.signal);
    return () => {
      controller.abort();
    };
  }, [runText, runAction, latest]);
}
