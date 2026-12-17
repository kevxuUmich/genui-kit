import { StrictMode, useId, useState, type ChangeEvent, type ReactElement } from "react";
import { createRoot } from "react-dom/client";
import { SCENE_MESSAGES } from "../scenes/script";
import { EMPTY, next, type Take } from "./take";
import "../tokens.css";
import "./pace.css";

type Saved = { kind: "idle" } | { kind: "saving" } | { kind: "saved" } | { kind: "failed"; reason: string };

function Message({ text, take, onTake }: { text: string; take: Take; onTake: (take: Take) => void }): ReactElement {
  const id = useId();
  const done = take.value === text && !take.wrong;
  const change = (event: ChangeEvent<HTMLTextAreaElement>) => {
    onTake(next(take, text, event.target.value, event.timeStamp));
  };
  return (
    <li className="msg" data-state={done ? "done" : take.wrong ? "wrong" : undefined}>
      <p id={id} className="text">{text}</p>
      <textarea aria-labelledby={id} rows={2} spellCheck={false} autoComplete="off" value={take.value} onChange={change} onPaste={(event) => { event.preventDefault(); }} />
      <p className="note" aria-live="polite">
        {done ? "Done." : take.wrong ? "That isn't the message. Clear the box and type it again, so every gap is a real one." : null}
      </p>
    </li>
  );
}

function Pace(): ReactElement {
  const [takes, setTakes] = useState<Take[]>(() => SCENE_MESSAGES.map(() => EMPTY));
  const [saved, setSaved] = useState<Saved>({ kind: "idle" });
  const ready = takes.every((take, i) => take.value === SCENE_MESSAGES[i] && !take.wrong);
  const save = async () => {
    setSaved({ kind: "saving" });
    const texts = Object.fromEntries(SCENE_MESSAGES.map((text, i) => [text, takes[i]?.gaps ?? []]));
    const answer = await fetch("/__pace", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ texts }) }).catch(() => null);
    setSaved(answer?.ok === true ? { kind: "saved" } : { kind: "failed", reason: answer ? await answer.text() : "The dev server didn't answer." });
  };
  return (
    <main>
      <h1>The scenes' pace</h1>
      <p>Type each message once, as you would type it to an assistant. The gaps between your keystrokes become the pace the demo's scenes type at.</p>
      <ol className="msgs">
        {SCENE_MESSAGES.map((text, i) => (
          <Message key={text} text={text} take={takes[i] ?? EMPTY} onTake={(take) => { setTakes((list) => list.map((old, j) => (j === i ? take : old))); }} />
        ))}
      </ol>
      <button type="button" disabled={!ready || saved.kind === "saving"} onClick={() => { void save(); }}>Save the pace</button>
      <p className="note" aria-live="polite">
        {saved.kind === "saved" ? "Saved to demo/src/scenes/pace.json." : saved.kind === "failed" ? saved.reason : null}
      </p>
    </main>
  );
}

const root = document.getElementById("root");
if (!root) throw new Error("The page has no #root to draw into.");
createRoot(root).render(
  <StrictMode>
    <Pace />
  </StrictMode>,
);
