import { useId, type ReactElement, type RefObject } from "react";
import { ActionIcon } from "./ActionIcon";
import { eachText, limitName, usedText } from "./limits";
import type { Agent } from "./use-agent";

export function Alone({ agent, heading }: { agent: Agent; heading: RefObject<HTMLHeadingElement | null> }): ReactElement {
  const id = useId();
  const { list, said, busy, takeBack, reorder } = agent;
  return (
    <section id="alone" className="alone" aria-labelledby={id}>
      <h3 id={id} ref={heading} className="feed-h" tabIndex={-1}>What your agent can do alone <span>{list.length}</span></h3>
      {list.length > 0 ? (
        <ul className="recs" aria-labelledby={id}>
          {list.map((status) => {
            const { allowance } = status;
            const name = limitName(allowance);
            return (
              <li key={allowance.id} className="rec">
                <span className="rec-tool" data-tool={allowance.action} aria-hidden="true"><ActionIcon action={allowance.action} /></span>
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
      ) : <p className="feed-none">Only what is private and can be undone. Everything else waits for you.</p>}
      <div className="alone-next">
        <button type="button" className="btn" data-kind="outline" aria-disabled={busy} onClick={busy ? undefined : () => { void reorder(); }}>Simulate the next reorder</button>
        <p role="status">{said}</p>
      </div>
    </section>
  );
}
