import type { Attached } from "genui-kit/react";
import { useId, useRef, useState, type ReactElement } from "react";
import { localTransport } from "../local-route";
import { HOME_SCENE } from "../scenes/script";
import type { DemoTransport } from "../transport";
import { ComposerBox, Slot, Status } from "./Composer";
import { DecisionLine } from "./DecisionLine";
import { Feed } from "./Feed";
import { RecordLine, ranEntry, sentEntry, type Entry } from "./Record";
import { Suggestions } from "./Suggestions";
import { useLoop, type Loop } from "../scenes/use-scene";
import { usePlayedScreen } from "./use-screen";
import type { Ran } from "./watch";
import { AgentSide, Greeting, HomeRail, Today } from "./Wireframe";

export function AgentHome({ transport }: { transport: DemoTransport }): ReactElement {
  const loop = useLoop("home");
  return (
    <section className="screen" aria-labelledby="home-h">
      <div className="wrap">
        <header className="cap">
          <h2 id="home-h">An agent home</h2>
          <p>What the agent is about to do waits as a card in the shape of the tool it will use, and nothing runs until you confirm. The composer works here too.</p>
        </header>
        <HomeBody key={loop.round} page={transport} loop={loop} />
      </div>
    </section>
  );
}

function HomeBody({ page, loop }: { page: DemoTransport; loop: Loop }): ReactElement {
  const doneId = useId();
  const [done, setDone] = useState<(Entry & { id: number })[]>([]);
  const add = (entry: Entry) => {
    setDone((list) => [...list, { ...entry, id: list.length }]);
  };
  const on = {
    ran: ({ action, fields }: Ran) => { add(ranEntry(action, fields)); },
    sent: (text: string, attached: Attached | null) => { add(sentEntry(text, attached)); },
  };
  const frame = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const { composer, path, quiet, stop, hand, onTake } = usePlayedScreen(page, on, { id: "home", steps: HOME_SCENE, opening: '[data-item="move"]', frame, onEnd: loop.end });
  return (
    <div className="app home" ref={frame} data-again={loop.round > 0 ? "" : undefined} data-ending={loop.ending && quiet ? "" : undefined} onPointerDownCapture={stop} onFocusCapture={stop}>
      <HomeRail />
      <div className="main">
        <div className="hm">
          <Greeting />
          <div className="gk">
            <ComposerBox composer={composer} field={field} label="Ask the agent" placeholder="Ask anything" tools={3} onTake={onTake} />
            <Slot composer={composer} quiet={quiet} />
            <DecisionLine line={composer.line} ui={composer.ui} path={path} />
            <Suggestions onPick={(text) => { hand(text); field.current?.focus(); }} />
            <Status composer={composer} quiet={quiet} />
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
  );
}
