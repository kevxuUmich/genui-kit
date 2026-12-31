import { reduce, type ComposerState, type JsonObject, type JsonValue } from "@kevinxu-cmd/genui-kit";
import { StrictMode, useSyncExternalStore, type ReactElement } from "react";
import { createRoot } from "react-dom/client";
import { cardView } from "../../../src/react/card-view";
import config from "../genui.config";
import { CardFrame, type FrameComposer } from "../screens/CardFrame";
import { viewFixture } from "../views/fixture";
import { ViewCard } from "../views/ViewCard";
import { DrawnHarness } from "./DrawnHarness";
import { KitHarness } from "./KitHarness";
import { answer, fill, scenario } from "./scenarios";
import "../tokens.css";

declare global {
  interface Window {
    harness: { fill(patch: JsonObject): void; answer(context: JsonValue): void };
  }
}

const params = new URLSearchParams(location.search);
const size = params.get("size") === "panel" ? "panel" : "card";
let state = scenario(params);

const listeners = new Set<() => void>();
const publish = (next: ComposerState) => {
  state = next;
  for (const listener of listeners) listener();
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

window.harness = {
  fill(patch) {
    publish(fill(state, { ...state.card?.fields, ...patch }));
  },
  answer(context) {
    publish(answer(state, context));
  },
};

const composer: FrameComposer = {
  pick(field, candidate, query) { publish(reduce(state, { type: "picked", field, candidate, query }, config)); },
  act: () => undefined,
  review: () => undefined,
  undo: () => undefined,
  confirm: () => undefined,
  sendToAgent: () => undefined,
  dismiss: () => undefined,
  force: () => undefined,
};

function Harness(): ReactElement {
  const { card } = useSyncExternalStore(subscribe, () => state);
  if (!card) throw new Error("The harness needs a card to render.");
  const view = cardView(card, config, (event) => { publish(reduce(state, event, config)); });
  const mode = view.props.mode === "compose" && params.get("mode") === "approve" ? "approve" : view.props.mode;
  return (
    <main data-size={size} data-mode={mode}>
      <CardFrame view={{ ...view, props: { ...view.props, mode } }} composer={composer} size={size} />
      <pre data-testid="fields">{JSON.stringify(card.fields, null, 2)}</pre>
    </main>
  );
}

function ViewHarness({ name }: { name: string }): ReactElement {
  return <main><ViewCard view={viewFixture(name)} asked={params.has("asked")} onRetry={() => undefined} {...(params.has("asked") ? { onContinue: () => undefined } : {})} /></main>;
}

const shown = params.get("view");
const drawn = params.get("drawn");
const root = document.getElementById("root");
if (!root) throw new Error("The harness has no #root to draw into.");
createRoot(root).render(
  <StrictMode>
    {params.has("kit") ? <KitHarness params={params} /> : drawn ? <DrawnHarness request={drawn === "next" ? "next" : "first"} /> : shown ? <ViewHarness name={shown} /> : <Harness />}
  </StrictMode>,
);
