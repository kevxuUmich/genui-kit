import { useEffect, useRef, useState } from "react";
import type { Allowance, AllowanceDraft, AllowanceStatus } from "../core";
import { newId } from "./id";
import type { AllowanceTransport, ErrorOp, OnError, TransportOptions } from "./transport";
import { useLatest } from "./use-latest";

type Session = { transport: AllowanceTransport; load: () => Promise<void> };

const optionsOf = (messageId: string, { signal } = new AbortController()): TransportOptions => ({ signal, messageId, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone });

export function useAllowances(options: { transport: AllowanceTransport; onError?: OnError }): {
  list: AllowanceStatus[];
  ready: boolean;
  grant: (allowance: AllowanceDraft) => Promise<Allowance | null>;
  revoke: (id: string) => Promise<boolean>;
  reload: () => void;
} {
  const { transport } = options;
  const latest = useLatest(options);
  const [messageId] = useState(newId);
  const [loaded, publish] = useState<{ transport: AllowanceTransport; list: AllowanceStatus[] } | null>(null);
  const active = useRef<Session | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    let current = 0;
    const load = async () => {
      const read = (current += 1);
      const fresh = () => !controller.signal.aborted && current === read;
      try {
        const list = await transport.allowances(optionsOf(messageId, controller));
        if (fresh()) publish({ transport, list });
      } catch (error) {
        if (!fresh()) return;
        publish(null);
        latest.current.onError?.("allowances", error);
      }
    };
    active.current = { transport, load };
    void load();
    return () => {
      controller.abort();
      active.current = null;
    };
  }, [transport, messageId, latest]);

  async function change<T>(op: ErrorOp, send: () => Promise<T>): Promise<T | null> {
    const session = active.current;
    if (session?.transport !== transport) return null;
    let result: T | null = null;
    try {
      result = await send();
    } catch (error) {
      if (active.current === session) latest.current.onError?.(op, error);
    }
    if (active.current !== session) return null;
    await session.load();
    return result;
  }

  const shown = loaded?.transport === transport ? loaded : null;
  return {
    list: shown?.list ?? [],
    ready: shown !== null,
    grant: (allowance) => change("grant", () => transport.grant(allowance, optionsOf(messageId))),
    revoke: async (id) => (await change("revoke", () => transport.revoke(id, optionsOf(messageId)).then(() => true))) === true,
    reload: () => { void active.current?.load(); },
  };
}
