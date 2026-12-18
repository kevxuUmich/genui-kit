import type { Attached } from "genui-kit/react";
import { useId, useRef, useState, type ReactElement, type RefObject } from "react";
import { localTransport } from "../local-route";
import { HOME_SCENE } from "../scenes/script";
import type { DemoTransport } from "../transport";
import { ComposerBox, Slot, Status, ToolHint } from "./Composer";
import { DecisionLine } from "./DecisionLine";
import { Feed } from "./Feed";
import { RecordLine, ranEntry, sentEntry, type Entry } from "./Record";
import { useLoop, type Loop } from "../scenes/use-scene";
import { usePlayedScreen, type PickExample } from "./use-screen";
import type { Ran } from "./watch";
import { AgentSide } from "./Details";

type Props = { transport: DemoTransport; pick: RefObject<PickExample | null>; name: string };

export function AgentHome(props: Props): ReactElement {
  const loop = useLoop("home");
  return (
    <section id="home" aria-label="An agent home">
      <HomeBody key={loop.round} {...props} loop={loop} />
    </section>
  );
}

function greeting(name: string): string {
  const hour = new Date().getHours();
  const time = hour < 12 ? "morning" : hour < 18 ? "afternoon" : "evening";
  return `Good ${time}${name ? `, ${name.split(/\s+/u)[0] ?? name}` : ""}`;
}

function HomeBody({ transport, pick, loop, name }: Props & { loop: Loop }): ReactElement {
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
  const { composer, path, quiet, stop, hand, onTake } = usePlayedScreen(transport, on, { field, pick, id: "home", steps: HOME_SCENE, opening: '[data-item="move"]', frame, onEnd: loop.end });
  return (
    <div className="app home" ref={frame} data-again={loop.round > 0 ? "" : undefined} data-ending={loop.ending && quiet ? "" : undefined} onPointerDownCapture={stop} onFocusCapture={stop}>
      <div className="main">
        <div className="hm">
          <h2>{greeting(name)}</h2>
          <div className="gk">
            <ComposerBox composer={composer} field={field} label="Ask the agent" placeholder="Ask anything, or describe a task" hand={hand} onTake={onTake} />
            <ToolHint active={!composer.text && !composer.card} />
            <Slot composer={composer} quiet={quiet} />
            <DecisionLine line={composer.line} ui={composer.ui} path={path} />
            <Status composer={composer} quiet={quiet} />
          </div>
          <Feed transport={localTransport} onDone={add} />
          <section id="done" className="done" aria-labelledby={doneId}>
            <h3 id={doneId} className="feed-h">Done today <span>{done.length}</span></h3>
            {done.length > 0 ? (
              <ol className="recs" aria-labelledby={doneId}>
                {done.map((entry) => <RecordLine key={entry.id} entry={entry} />)}
              </ol>
            ) : <p className="feed-none">No completed tasks yet.</p>}
          </section>
        </div>
      </div>
      <AgentSide count={done.length} />
    </div>
  );
}
