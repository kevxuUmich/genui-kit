import type { DecisionLine as Line } from "@kevinxu-cmd/genui-kit/react";
import { useId, type ReactElement } from "react";
import { recordings } from "../recordings/bindings";
import { labelOf } from "./fields";
import { SymbolIcon } from "./Symbol";
import { useDecisionTip } from "./use-decision-tip";
import type { Path } from "./watch";

type Props = { line: Line; path: Path; inCard?: boolean };
const steps = { parse: "Read the request", entities: "Identify names", lookup: "Look up matches", texts: "Draft text" };
const score = (value: number) => String(Math.round(value * 100));
const percent = (value: number) => `${score(value)}%`;
const actionName = (action: string) => action === "none" ? "No action" : labelOf(action);

function sourceOf(line: Line, path: Path): string {
  if (line.source === "offline") return "The offline matcher compared your text with example requests.";
  if (line.source === "user") return "You chose this action for a similar request before.";
  if (line.source === "pin") return "Your request matched a phrase assigned to this action.";
  if (path === "live") return `A live model (${line.model ?? "classifier"}) scored your request.`;
  if (recordings.source === "seeded") return "These scores come from a sample answer in the demo.";
  const { decide, write } = recordings.models;
  return `Recorded on ${recordings.recordedAt ?? "an earlier date"} with ${decide ?? "a classifier"} and ${write ?? "a writer"}.`;
}

function Timings({ line }: { line: Line }): ReactElement {
  const longest = Math.max(...line.steps.map(({ ms }) => ms), 1);
  return (
    <table aria-label="Card preparation time">
      <caption>Card preparation</caption>
      <tbody>
        {line.steps.map(({ step, ms }, index) => (
          <tr key={index}>
            <th scope="row">{steps[step]}</th>
            <td><span className="gk-track"><i style={{ width: percent(ms / longest) }} /></span></td>
            <td>{ms < 1 ? "<1" : String(Math.round(ms))} ms</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Breakdown({ line, path }: Props): ReactElement {
  const next = Math.max(0, line.p1 - line.margin);
  const lead = score(line.margin);
  const difference = lead === "0" ? "The scores are nearly tied." : `The lead is ${lead} percentage ${lead === "1" ? "point" : "points"}.`;
  return (
    <>
      <strong>{line.stale ? "Previous match" : "Best match"} · {actionName(line.action)}</strong>
      <div className="gk-score">Confidence <b>{percent(line.p1)}</b></div>
      <span className="gk-track"><i style={{ width: percent(line.p1) }} /></span>
      <div className="gk-score">Next best match <b>{percent(next)}</b></div>
      <span className="gk-track"><i style={{ width: percent(next) }} /></span>
      <p>{difference} {sourceOf(line, path)}</p>
      {line.steps.length > 0 && <Timings line={line} />}
    </>
  );
}

export function DecisionLine({ line, path, inCard = false }: Props): ReactElement {
  const id = useId();
  const summary = `${actionName(line.action)}, ${percent(line.p1)} confidence, ${score(line.margin)} point lead`;
  const { button, tip, open, show, leave, cancel, toggle, changed } = useDecisionTip();
  return (
    <div className={inCard ? "gk-info" : "gk-line"} onPointerLeave={leave} onPointerEnter={cancel}>
      <button ref={button} className="gk-why" type="button" aria-expanded={open} aria-describedby={open ? id : undefined}
        aria-label={inCard ? "Decision details" : `Decision details, ${summary}`} popoverTarget={id}
        onPointerEnter={(event) => { if (event.pointerType === "mouse") show(); }}
        onFocus={(event) => { if (event.currentTarget.matches(":focus-visible")) show(); }}
        onBlur={() => { tip.current?.hidePopover(); }}
        onClick={(event) => { event.preventDefault(); toggle(); }}>
        {!inCard && (
          <>
            <span className="gk-match">{line.stale ? "Previous match" : actionName(line.action)}</span>
            <span className="gk-confidence">{percent(line.p1)}<span> confidence</span></span>
            <span className="gk-lead">{score(line.margin)} pt lead</span>
          </>
        )}
        <SymbolIcon name="info" />
      </button>
      <div ref={tip} id={id} role="tooltip" className="gk-tip" popover="auto"
        onBeforeToggle={(event) => { changed(event.newState === "open"); }}>
        <Breakdown line={line} path={path} />
      </div>
    </div>
  );
}
