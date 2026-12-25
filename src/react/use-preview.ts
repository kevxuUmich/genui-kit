import { useState } from "react";
import { canonicalJson, changesBetween, draftAllowance, effectsOf, initialComposer, judge, reduce, type Account, type ActionSpec, type AllowanceDraft, type Change, type ComposerEvent, type ComposerState, type Effects, type GenuiConfig, type JsonObject, type Reason } from "../core";
import { newCard } from "../core/composer/card";
import { present } from "./card-view";
import { newId } from "./id";
import type { LookAlikeProps } from "./look-alike";
import type { OnError, Transport } from "./transport";
import { useCardContext } from "./use-card-context";

export type PreviewOptions = { config: GenuiConfig; transport: Transport; action?: string; ran?: boolean; reasons?: Reason[]; timeZone?: string; onError?: OnError };
export type Preview<F extends JsonObject> = { action: string | null; props: Omit<LookAlikeProps<F>, "size">; changes: Change[]; account: Account | null; reasons: Reason[]; offer: AllowanceDraft | null };

function actionOf(config: GenuiConfig, toolName: string, named: string | undefined): string | null {
  if (named !== undefined && Object.hasOwn(config.actions, named)) return named;
  return Object.entries(config.actions).find(([, spec]) => spec.tool === toolName)?.[0] ?? null;
}

function foundBy(reasons: Reason[]): Effects {
  const money = reasons.find((reason) => reason.kind === "money");
  const social = reasons.find((reason) => reason.kind === "social");
  return { ...(money && { money: money.money }), ...(social && { reaches: social.reaches }) };
}

function limitsOf(spec: ActionSpec | undefined, action: string, fields: JsonObject, sent: Reason[] | undefined): { reasons: Reason[]; offer: AllowanceDraft | null } {
  const claimed = effectsOf(spec, fields);
  const verdict = judge({ spec, action, fields, effects: claimed, allowances: [] });
  const reasons = sent ?? (verdict.act === "ask" ? verdict.reasons : []);
  return { reasons, offer: draftAllowance(spec, action, claimed && { ...claimed, ...foundBy(reasons) }) };
}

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
    return { ...initialComposer, card: { ...newCard(action, "app"), fields: args, stage: "open", ...kept } };
  };
  const card = current(stored).card;
  const dispatch = (event: ComposerEvent) => {
    setStored((previous) => ({ key, state: reduce(current(previous), event, config) }));
  };
  const spec = action === null ? undefined : config.actions[action];
  useCardContext(ran ? null : card, spec, transport, dispatch, messageId, timeZone, options.onError);
  const changes = card ? changesBetween(args, card.fields) : [];
  const { reasons, offer } = limitsOf(spec, action ?? toolName, card?.fields ?? args, changes.length === 0 ? options.reasons : undefined);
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
    changes,
    account: card?.account ?? null,
    reasons: ran ? [] : reasons,
    offer: ran ? null : offer,
  };
}
