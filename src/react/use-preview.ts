import { useState } from "react";
import { canonicalJson, changesBetween, initialComposer, reduce, type Account, type Card, type Change, type ComposerEvent, type ComposerState, type GenuiConfig, type JsonObject } from "../core";
import { present } from "./card-view";
import { newId } from "./id";
import type { LookAlikeProps } from "./look-alike";
import type { OnError, Transport } from "./transport";
import { useCardContext } from "./use-card-context";

export type PreviewOptions = { config: GenuiConfig; transport: Transport; action?: string; ran?: boolean; timeZone?: string; onError?: OnError };
export type Preview<F extends JsonObject> = { action: string | null; props: Omit<LookAlikeProps<F>, "size">; changes: Change[]; account: Account | null };

function actionOf(config: GenuiConfig, toolName: string, named: string | undefined): string | null {
  if (named !== undefined && Object.hasOwn(config.actions, named)) return named;
  return Object.entries(config.actions).find(([, spec]) => spec.tool === toolName)?.[0] ?? null;
}

const cardFor = (action: string, fields: JsonObject): Card => ({
  action,
  key: null,
  text: null,
  fields,
  mine: [],
  picks: [],
  fill: null,
  asked: null,
  context: undefined,
  account: null,
  stage: "open",
  result: null,
  error: null,
  errorCode: null,
  chosenBy: "app",
  offer: null,
});

export function usePreview<F extends JsonObject>(toolName: string, args: F, options: PreviewOptions): Preview<F> {
  const { config, transport, ran = false } = options;
  const action = actionOf(config, toolName, options.action);
  const key = canonicalJson([action, args]);
  const [stored, setStored] = useState<{ key: string; state: ComposerState } | null>(null);
  const [messageId] = useState(newId);
  const timeZone = options.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  const current = (previous: typeof stored): ComposerState => {
    if (previous?.key === key) return previous.state;
    if (action === null) return initialComposer;
    const last = previous?.state.card;
    const kept = last?.action === action ? { asked: last.asked, context: last.context, account: last.account } : {};
    return { ...initialComposer, card: { ...cardFor(action, args), ...kept } };
  };
  const card = current(stored).card;
  const dispatch = (event: ComposerEvent) => {
    setStored((previous) => ({ key, state: reduce(current(previous), event, config) }));
  };
  useCardContext(ran ? null : card, action === null ? undefined : config.actions[action], transport, dispatch, messageId, timeZone, options.onError);
  return {
    action,
    props: {
      fields: (card?.fields ?? args) as F,
      context: card?.context,
      set: (patch) => {
        if (!ran) dispatch({ type: "set", patch: present(patch) });
      },
      mode: ran ? "record" : "approve",
    },
    changes: card ? changesBetween(args, card.fields) : [],
    account: card?.account ?? null,
  };
}
