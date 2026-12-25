import { reduce, type ComposerEvent } from "@kevinxu-cmd/genui-kit";
import { useState } from "react";
import { cardView } from "../../../src/react/card-view";
import config from "../../../demo/src/genui.config";
import { scenario } from "../../../demo/src/harness/scenarios";
import { CardFrame, type FrameComposer } from "../../../demo/src/screens/CardFrame";
import { Panel } from "../../../demo/src/screens/Panel";
import { examples } from "../../../demo/visual/cases";

type Props = { id: string; state: string; size: "card" | "panel" };

export function Draft({ id, state, size }: Props) {
  const card = ["card-frame", "panel", "chips"].includes(id) ? "mail" : id;
  const variant = id === "chips" ? "ambiguous" : state;
  const sample = examples.find((item) => item.card === card && item.size === size && (item.state ?? item.mode) === variant);
  const [draft, update] = useState(() => scenario(new URLSearchParams(sample ?? { card })));
  const [notice, note] = useState("");
  function dispatch(event: ComposerEvent) {
    update((current) => reduce(current, event, config));
  }
  if (notice || !draft.card) return <div className="cluster">{notice || "Draft dismissed"}<button type="button" className="btn" data-kind="outline"
    onClick={() => { note(""); update(scenario(new URLSearchParams(sample ?? { card }))); }}>Restore draft</button></div>;
  const key = draft.card.key ?? "";
  const view = cardView(draft.card, config, dispatch, undefined, true);
  const confirm = () => {
    dispatch({ type: "confirmed" });
    dispatch({ type: "ran", answer: { ok: true, result: { sent: false } } });
  };
  const composer: FrameComposer = {
    pick: (field, candidate, query) => { dispatch({ type: "picked", field, candidate, query }); },
    review: () => { dispatch({ type: "opened", key: "review" }); },
    act: () => {
      dispatch({ type: "opened", key: "review" });
      confirm();
    },
    confirm,
    undo: () => {
      dispatch({ type: "undoing" });
      dispatch({ type: "undid", key, ok: true });
    },
    dismiss: () => { note("Draft dismissed"); },
    sendToAgent: () => { note("Handed off in this preview"); },
    force: (action) => { dispatch({ type: "forced", action }); },
  };
  if (id === "panel") return <Panel actions={["send_email"]} composer={composer} view={state === "session" ? null : view} quiet={false} />;
  if (sample?.mode === "approve" && view.props.mode === "compose") view.props.mode = "approve";
  return <CardFrame view={view} composer={composer} size={size} />;
}
