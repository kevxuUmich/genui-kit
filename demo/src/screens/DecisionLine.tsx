import type { UiState } from "genui-kit";
import type { DecisionLine as Line } from "genui-kit/react";
import { useId, useState, type ReactElement } from "react";
import { recordings, type Recordings } from "../recordings/bindings";
import type { Path } from "./watch";

type Props = { line: Line | null; ui: UiState; path: Path };

export function sourceText(line: Line, path: Path, from: Recordings): string {
  if (line.source === "offline") return "offline matcher";
  if (line.source === "user") return "your earlier pick";
  if (line.source === "pin") return "pin";
  if (path === "live") return `live, ${line.model ?? "model"}`;
  if (from.source === "seeded") return "sample, not yet recorded";
  return `recorded with ${from.models.decide ?? "a model"} and ${from.models.write ?? "a writer"} on ${from.recordedAt ?? "a past day"}`;
}

function noteOf(line: Line, path: Path, from: Recordings): string {
  if (line.source !== "model") return "Decided in your browser, without a model.";
  if (path === "live") return "Decided and filled live, by the models named above.";
  return from.source === "seeded" ? "Replayed in your browser from sample answers, written by hand until the real ones are recorded." : "Replayed in your browser from answers the models gave when they were recorded.";
}

const msText = (ms: number) => `${String(Math.max(0, Math.round(ms)))} ms`;

export function DecisionLine({ line, ui, path }: Props): ReactElement {
  const [open, setOpen] = useState(false);
  const id = useId();
  if (!line) return <div className="gk-line" />;
  const tail = `p ${line.p1.toFixed(2)} · margin ${line.margin.toFixed(2)} · ${sourceText(line, path, recordings)}`;
  const cut = tail.lastIndexOf(" ") + 1;
  return (
    <>
      <div className="gk-line">
        <button type="button" className="gk-why" aria-expanded={open} aria-controls={id} onClick={() => { setOpen(!open); }}>
          <span className="dot" data-state={ui.kind} aria-hidden="true" />
          <code>{line.action}</code> · {tail.slice(0, cut)}
          <span className="nw">
            {tail.slice(cut)}
            <svg className="i" viewBox="0 0 20 20" aria-hidden="true" focusable="false"><path d="m6 8 4 4 4-4" /></svg>
          </span>
        </button>
      </div>
      <div className="gk-steps" id={id} hidden={!open}>
        {line.steps.length > 0 ? (
          <table aria-label="The fill's steps">
            <tbody>
              {line.steps.map((step, index) => (
                <tr key={index}>
                  <th scope="row">{step.step}</th>
                  <td className="n">{msText(step.ms)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p>Nothing is filled yet. Enter opens the card and fills it.</p>
        )}
        <p>{noteOf(line, path, recordings)}</p>
      </div>
    </>
  );
}
