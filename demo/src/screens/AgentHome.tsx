import { useId, useRef, useState, type ReactElement } from "react";
import { localTransport } from "../local-route";
import type { DemoTransport } from "../transport";
import { ComposerBox, Slot, Status } from "./Composer";
import { DecisionLine } from "./DecisionLine";
import { Feed } from "./Feed";
import { RecordLine, ranEntry, sentEntry, type Entry } from "./Record";
import { Suggestions } from "./Suggestions";
import { useScreen } from "./use-screen";
import { AgentSide, Greeting, HomeRail, Today } from "./Wireframe";

export function AgentHome({ transport }: { transport: DemoTransport }): ReactElement {
  const doneId = useId();
  const field = useRef<HTMLTextAreaElement>(null);
  const [done, setDone] = useState<(Entry & { id: number })[]>([]);
  const add = (entry: Entry) => {
    setDone((list) => [...list, { ...entry, id: list.length }]);
  };
  const { composer, path } = useScreen(transport, {
    ran: ({ action, fields }) => { add(ranEntry(action, fields)); },
    sent: (text, attached) => { add(sentEntry(text, attached)); },
  });
  return (
    <section className="screen" aria-labelledby="home-h">
      <div className="wrap">
        <header className="cap">
          <h2 id="home-h">An agent home</h2>
          <p>What the agent is about to do waits as a card in the shape of the tool it will use, and nothing runs until you confirm. The composer works here too.</p>
        </header>
        <div className="app home">
          <HomeRail />
          <div className="main">
            <div className="hm">
              <Greeting />
              <div className="gk">
                <ComposerBox composer={composer} field={field} label="Ask the agent" placeholder="Ask anything" tools={3} />
                <Slot composer={composer} />
                <DecisionLine line={composer.line} ui={composer.ui} path={path} />
                <Suggestions onPick={(text) => { composer.setText(text); field.current?.focus(); }} />
                <Status composer={composer} />
              </div>
              <Feed transport={localTransport} onDone={add} />
              {done.length > 0 ? (
                <section className="done" aria-labelledby={doneId}>
                  <h3 id={doneId} className="feed-h">Done today</h3>
                  <ol className="recs" aria-labelledby={doneId}>
                    {done.map((entry) => <RecordLine key={entry.id} entry={entry} />)}
                  </ol>
                </section>
              ) : null}
              <Today />
            </div>
          </div>
          <AgentSide />
        </div>
      </div>
    </section>
  );
}
