import type { JsonObject } from "@kevinxu-cmd/genui-kit";
import type { Transport } from "@kevinxu-cmd/genui-kit/react";
import type { DemoTransport } from "../transport";

export type Path = "live" | "local";
export type Ran = { action: string; fields: JsonObject; key: string };
export type Heard = { ran: (ran: Ran) => void; undone: (key: string) => void };
export type Watched = Transport & Pick<DemoTransport, "undo"> & { path: () => Path; subscribe: (listener: () => void) => () => void };

export function watched(base: DemoTransport, on: Heard): Watched {
  let last: string | null = null;
  const listeners = new Set<() => void>();
  return {
    ...base,
    decide: async (text, o) => {
      const answer = await base.decide(text, o);
      last = o.messageId;
      for (const listener of listeners) listener();
      return answer;
    },
    run: async (request, o) => {
      const answer = await base.run(request, o);
      if (answer.ok) on.ran({ action: request.action, fields: request.fields, key: request.key });
      return answer;
    },
    undo: async (request, o) => {
      const answer = await base.undo(request, o);
      if (answer.ok) on.undone(request.key);
      return answer;
    },
    path: () => (last === null ? "local" : base.pathOf(last)),
    subscribe: (listener) => {
      listeners.add(listener);
      const off = base.subscribe(listener);
      return () => {
        listeners.delete(listener);
        off();
      };
    },
  };
}
