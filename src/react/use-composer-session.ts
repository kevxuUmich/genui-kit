import { useLayoutEffect, useRef, useState } from "react";
import { initialComposer, reduce, type ComposerEvent, type ComposerState, type GenuiConfig } from "../core";
import { newId } from "./id";
import { useLatest } from "./use-latest";

type Owner = { org: string; user: string };

export function useComposerSession(config: GenuiConfig, { org, user }: Owner) {
  const [owner, setOwner] = useState({ org, user });
  const [messageId, setMessageId] = useState(newId);
  const [state, setState] = useState(initialComposer);
  const latest = useLatest({ state, config });
  const live = useRef<{ owner: Owner; state: ComposerState } | null>(null);
  if (owner.org !== org || owner.user !== user) {
    setOwner({ org, user });
    setMessageId(newId);
    setState(initialComposer);
  }
  useLayoutEffect(() => {
    live.current = { owner, state: latest.current.state };
    return () => { live.current = null; };
  }, [owner, latest]);
  const active = () => live.current?.owner === owner;
  return {
    state, messageId, active,
    dispatch: (event: ComposerEvent, stillHolds: (now: ComposerState) => boolean = () => true) => {
      const session = live.current;
      if (session?.owner !== owner) return false;
      if (!stillHolds(session.state)) return false;
      const next = reduce(session.state, event, latest.current.config);
      if (next === session.state) return false;
      session.state = next;
      setState(next);
      return true;
    },
    newMessage: () => {
      if (active()) setMessageId(newId());
    },
  };
}
