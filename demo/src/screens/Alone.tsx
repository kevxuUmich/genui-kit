import { useId, type ReactElement, type RefObject } from "react";
import { ActionIcon } from "./ActionIcon";
import { InfoTip } from "./InfoTip";
import { eachText, limitName, usedText } from "./limits";
import type { Agent } from "./use-agent";

export function Alone({ agent, heading }: { agent: Agent; heading: RefObject<HTMLHeadingElement | null> }): ReactElement {
  const id = useId();
  const { list, said, busy, takeBack, reorder } = agent;
  return (
    <section id="alone" className="alone" aria-labelledby={id}>
      <div className="feed-head">
        <h3 id={id} ref={heading} className="feed-h" tabIndex={-1}>What your agent can do alone{list.length > 0 ? <> <span>{list.length}</span></> : null}</h3>
        <InfoTip label="When your agent acts alone">Your agent acts alone when something only affects you and you can undo it. It asks you about everything else, unless you set a limit.</InfoTip>
      </div>
      {list.length > 0 ? (
        <ul className="recs" aria-labelledby={id}>
          {list.map((status) => {
            const { allowance } = status;
            const name = limitName(allowance);
            return (
              <li key={allowance.id} className="rec">
                <span className="frame-icon" data-tool={allowance.action} aria-hidden="true"><ActionIcon action={allowance.action} /></span>
                <span className="rec-t">
                  <b>{name}</b>
                  <span className="rec-d">{eachText(allowance)}</span>
                  <small>{usedText(status)}</small>
                </span>
                <button type="button" className="btn" data-kind="outline" onClick={(event) => {
                  const focusVisible = event.detail === 0;
                  void takeBack(allowance.id).then(() => heading.current?.focus({ preventScroll: true, focusVisible }));
                }}>Take back<span className="sr"> {name}</span></button>
              </li>
            );
          })}
        </ul>
      ) : null}
      <div className="alone-next">
        <button type="button" className="btn" data-kind="outline" aria-disabled={busy} onClick={busy ? undefined : () => { void reorder(); }}>Simulate the next reorder</button>
        <p role="status">{said}</p>
      </div>
    </section>
  );
}
