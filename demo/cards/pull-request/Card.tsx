import type { Candidate } from "@kevinxu-cmd/genui-kit";
import type { LookAlikeProps } from "@kevinxu-cmd/genui-kit/react";
import { useId, useState, type KeyboardEvent, type ReactElement } from "react";
import { Conversation, type Pictures } from "./Conversation";
import { Files } from "./Files";
import { Icon } from "./icons";
import { openPull, pullOf, waitingIn, type Pull, type ReviewContext, type ReviewFields } from "./logic";
import { Review } from "./Review";
import "./card.css";

export type ReviewProps = LookAlikeProps<ReviewFields, ReviewContext> & { pictures?: Pictures };

function Head({ named, pull }: { named: Candidate; pull: Pull | null }): ReactElement {
  return (
    <div className="pr-head">
      <span className="pr-repo"><Icon name="repo" />{pull ? <span><b>{pull.owner}</b> / <b>{pull.repo}</b></span> : named.detail}</span>
      <strong className="pr-title">{pull?.title ?? named.label}{pull ? <span> #{pull.number}</span> : null}</strong>
      {pull ? (
        <div className="pr-meta">
          <span className="pr-open"><Icon name="pull" />Open</span>
          <span className="pr-merge">
            <b>{pull.author.login}</b> wants to merge {pull.commits} {pull.commits === 1 ? "commit" : "commits"} into <span className="pr-branch">{pull.base}</span> from <span className="pr-branch">{pull.branch}</span>
          </span>
        </div>
      ) : null}
    </div>
  );
}

function Tabs({ pull, pictures }: { pull: Pull; pictures: Pictures }): ReactElement {
  const [shown, show] = useState(0);
  const id = useId();
  const tabs = [
    { name: "Conversation", icon: "talk", content: <Conversation pull={pull} pictures={pictures} /> },
    { name: "Files changed", icon: "diff", count: pull.files.length, content: <Files files={pull.files} fixed={false} /> },
  ] as const;
  const move = (event: KeyboardEvent<HTMLDivElement>) => {
    const to = { ArrowLeft: 1 - shown, ArrowRight: 1 - shown, Home: 0, End: 1 }[event.key];
    const button = to === undefined ? undefined : event.currentTarget.children[to];
    if (to === undefined || !(button instanceof HTMLElement)) return;
    event.preventDefault();
    show(to);
    button.focus();
  };
  return (
    <>
      <div className="pr-tabs" role="tablist" aria-label="Pull request" onKeyDown={move}>
        {tabs.map((tab, i) => (
          <button key={tab.name} type="button" role="tab" id={`${id}tab${String(i)}`} aria-controls={`${id}panel${String(i)}`} aria-selected={shown === i} tabIndex={shown === i ? 0 : -1} onClick={() => { show(i); }}>
            <Icon name={tab.icon} />{tab.name}{"count" in tab ? <span>{tab.count}</span> : null}
          </button>
        ))}
      </div>
      {tabs.map((tab, i) => <div key={tab.name} role="tabpanel" id={`${id}panel${String(i)}`} aria-labelledby={`${id}tab${String(i)}`} hidden={shown !== i}>{tab.content}</div>)}
    </>
  );
}

function Waiting({ waiting, onPick }: { waiting: Candidate[]; onPick: (pull: Candidate) => void }): ReactElement {
  const id = useId();
  return (
    <div className="pr-waiting">
      <strong id={id}>Waiting for your review</strong>
      <ul aria-labelledby={id}>
        {waiting.map((pull) => (
          <li key={pull.id}><button type="button" onClick={() => { onPick(pull); }}><Icon name="pull" /><span><b>{pull.label}</b><small>{pull.detail}</small></span></button></li>
        ))}
      </ul>
    </div>
  );
}

function Unnamed({ fields, context, size, set }: ReviewProps): ReactElement {
  const waiting = waitingIn(fields, context);
  if (size === "panel") return <p className="pr-empty">Choose a pull request to see what it changes.</p>;
  if (waiting?.length) return <Waiting waiting={waiting} onPick={(pull) => { set({ pull }); }} />;
  if (waiting) return <p className="pr-empty">No pull requests are waiting for your review.</p>;
  return <p className="pr-empty">{fields.pull === null ? "More than one pull request matches." : "No pull request yet."}</p>;
}

export function Card(props: ReviewProps): ReactElement {
  const { fields, context, size, mode, set, pictures = {} } = props;
  const named = pullOf(fields);
  const pull = openPull(fields, context);
  return (
    <div className="pr" data-size={size}>
      {named ? <Head named={named} pull={pull} /> : <Unnamed {...props} />}
      {pull && size === "panel" ? <Files key={pull.id} files={pull.files} fixed /> : null}
      {pull && size === "card" ? <Tabs key={pull.id} pull={pull} pictures={pictures} /> : null}
      {named && size === "card" ? <Review fields={fields} set={set} mode={mode} pull={pull} /> : null}
    </div>
  );
}
