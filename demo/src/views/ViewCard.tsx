import type { Generated } from "genui-kit/react";
import { useId, type ReactElement } from "react";
import { Drawing } from "./parts";
import "../screens/card-frame.css";
import "./views.css";

type Props = { view: Generated; asked?: boolean; onRetry: () => void; onContinue?: () => void };

const FAILED = new Map([
  ["unsupported", "Sent to the agent. Building a view needs the live version of this demo, but the infectious diseases example works here."],
  ["cap", "Sent to the agent. The demo has built all the views it can today."],
  ["limit", "That was a lot of requests at once. Wait a minute, then try again."],
]);
const FINAL = new Set(["unsupported", "cap"]);

function statusOf({ status, parts, error }: Generated): string {
  if (status === "building") return parts.length > 0 ? "Drawing the next part" : "Building a view";
  if (status === "none") return "Sent to the agent. There was nothing to draw.";
  if (status === "done") return "The view is ready.";
  return FAILED.get(error ?? "") ?? (parts.length > 0 ? "The view stopped before it was finished." : "The view could not be built.");
}

export function ViewCard({ view, asked = false, onRetry, onContinue }: Props): ReactElement {
  const titleId = useId();
  const { text, title, parts, status, error } = view;
  const retry = status === "cut" && !FINAL.has(error ?? "");
  const heading = asked ? text : title;
  const goOn = parts.length > 0 || status === "building" ? onContinue : undefined;
  return (
    <article className="frame vw" data-status={status} {...(heading ? { "aria-labelledby": titleId } : { "aria-label": text })} aria-busy={status === "building"}>
      {heading ? (
        <header className="vw-head">
          <h3 id={titleId}>{heading}</h3>
          {asked && title ? <p>{title}</p> : null}
          {parts.length > 0 ? <p className="vw-from">Estimates from the model, not looked up</p> : null}
        </header>
      ) : null}
      {parts.map((part, index) => (
        <section key={index} className="vw-part" data-kind={part.kind} aria-label={part.title}>
          <h4>{part.title}</h4>
          <Drawing part={part} />
        </section>
      ))}
      <p role="status" className={status === "done" ? "sr" : "vw-status"}>{statusOf(view)}</p>
      {retry || goOn ? (
        <div className="frame-foot">
          {retry ? <button type="button" className="btn" data-kind="outline" onClick={onRetry}>Try again</button> : null}
          {goOn ? <button type="button" className="btn" data-kind="outline" onClick={goOn}>Continue in chat</button> : null}
        </div>
      ) : null}
    </article>
  );
}
