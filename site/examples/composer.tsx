"use client";

import { fetchTransport, useComposer } from "@kevinxu-cmd/genui-kit/react";
import config from "./genui.config";

const transport = fetchTransport("/api/genui");

export default function Page() {
  const composer = useComposer({
    config,
    transport,
    who: { org: "local", user: "reader" },
    onSend: (text) => { console.log(text); },
  });
  const { card } = composer;
  const body = card?.props.fields.body;

  return (
    <main>
      {card?.stage === "shown" && <button onClick={composer.review}>Review</button>}
      {card?.stage === "done" && typeof card.result === "string" && <output>Received: {card.result}</output>}
      {card && (card.stage === "open" || card.stage === "failed" || card.stage === "running") && (
        <fieldset>
          <legend>{card.label}</legend>
          {card.error && <p role="alert">{card.error}</p>}
          <input
            aria-label="Note"
            value={typeof body === "string" ? body : ""}
            readOnly={card.props.mode === "record"}
            onChange={(event) => { card.props.set({ body: event.target.value }); }}
          />
          <button disabled={!card.canConfirm} onClick={composer.confirm}>
            Confirm
          </button>
        </fieldset>
      )}
      <textarea
        aria-label="Message"
        value={composer.text}
        onChange={(event) => { composer.setText(event.target.value); }}
        onKeyDown={composer.onKeyDown}
      />
    </main>
  );
}
