import type { JsonObject, JsonValue } from "genui-kit";
import type { CardView } from "genui-kit/react";
import { StrictMode, useSyncExternalStore, type ReactElement } from "react";
import { createRoot } from "react-dom/client";
import { fixture as event } from "../../cards/event/fixture";
import { fixture as mail } from "../../cards/mail/fixture";
import { fixture as message } from "../../cards/message/fixture";
import { fixture as issue } from "../../cards/issue/fixture";
import { fixture as timeOff } from "../../cards/time-off/fixture";
import { CardFrame, type FrameComposer } from "../screens/CardFrame";
import { defined, labelOf } from "../screens/fields";
import "../tokens.css";

declare global {
  interface Window {
    harness: { fill(patch: JsonObject): void };
  }
}

type Fixture = { fields: JsonObject; context: JsonValue | undefined };
type State = { fields: JsonObject; mine: ReadonlySet<string> };

const CARDS: Record<string, { action: string; fixture: Fixture }> = {
  mail: { action: "send_email", fixture: mail },
  message: { action: "post_message", fixture: message },
  event: { action: "create_event", fixture: event },
  "time-off": { action: "request_time_off", fixture: timeOff },
  issue: { action: "create_issue", fixture: issue },
};
const MODES = ["compose", "approve", "record"] as const;
const NOTHING: FrameComposer = { pick: () => undefined, review: () => undefined, confirm: () => undefined, sendToAgent: () => undefined, dismiss: () => undefined, force: () => undefined };

const params = new URLSearchParams(location.search);
const card = CARDS[params.get("card") ?? ""] ?? CARDS.mail;
const size = params.get("size") === "panel" ? "panel" : "card";
const mode = MODES.find((name) => name === params.get("mode")) ?? "compose";

let state: State = { fields: card?.fixture.fields ?? {}, mine: new Set() };
const listeners = new Set<() => void>();
const publish = (next: State) => {
  state = next;
  for (const listener of listeners) listener();
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

const set = (patch: JsonObject) => {
  publish({ fields: { ...state.fields, ...patch }, mine: new Set([...state.mine, ...Object.keys(patch)]) });
};

window.harness = {
  fill(patch) {
    const open = Object.entries(patch).filter(([name]) => !state.mine.has(name));
    publish({ ...state, fields: { ...state.fields, ...Object.fromEntries(open) } });
  },
};

function Harness(): ReactElement {
  const { fields } = useSyncExternalStore(subscribe, () => state);
  const action = card?.action ?? "";
  const view: CardView = {
    action,
    label: labelOf(action),
    props: { fields, context: card?.fixture.context, set: (patch) => { set(defined(patch)); }, mode },
    picks: [],
    missing: [],
    canConfirm: true,
    filling: false,
    stage: mode === "record" ? "done" : "open",
    account: { id: "you", label: "you@company.example" },
    offer: null,
    result: null,
    error: null,
    errorCode: null,
  };
  return (
    <main data-size={size}>
      <CardFrame view={view} composer={NOTHING} size={size} />
      <pre data-testid="fields">{JSON.stringify(fields, null, 2)}</pre>
    </main>
  );
}

const root = document.getElementById("root");
if (!root) throw new Error("The harness has no #root to draw into.");
createRoot(root).render(
  <StrictMode>
    <Harness />
  </StrictMode>,
);
