import type { Attached, Generated, GeneratedViews } from "@kevinxu-cmd/genui-kit/react";
import { useId, useRef, useState, type ReactElement, type RefObject } from "react";
import { localTransport } from "../local-route";
import type { DemoTransport } from "../transport";
import { latestOf } from "../views/latest";
import { ViewCard } from "../views/ViewCard";
import { ComposerBox, DraftCard, SuggestionRow, Status, ToolHint } from "./Composer";
import { Feed } from "./Feed";
import { Alone } from "./Alone";
import { InfoTip } from "./InfoTip";
import { RecordLine, ranEntry, sentEntry } from "./Record";
import { useAgent } from "./use-agent";
import { useLoop, type Loop } from "../scenes/use-scene";
import { usePlayedScreen, type PickExample } from "./use-screen";
import type { Ran } from "./watch";
import { AgentSide } from "./Details";

type Props = { transport: DemoTransport; drawn: GeneratedViews; pick: RefObject<PickExample | null>; name: string; onContinue: (view: Generated) => void };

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

function HomeBody({ transport, drawn, pick, loop, name, onContinue }: Props & { loop: Loop }): ReactElement {
  const doneId = useId();
  const agent = useAgent();
  const { done, add } = agent;
  const count = done.filter(({ undo }) => undo !== "undone").length;
  const [asked, setAsked] = useState<string[]>([]);
  const on = {
    ran: ({ action, fields, key }: Ran) => { add(ranEntry(action, fields, key)); },
    undone: (key: string) => { agent.mark(key, "undone"); },
    sent: (text: string, attached: Attached | null) => {
      add(sentEntry(text, attached));
      if (attached) return;
      const id = drawn.generate(text, latestOf(drawn.views, asked));
      setAsked((list) => [...list, id]);
    },
  };
  const frame = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const limits = useRef<HTMLHeadingElement>(null);
  const { composer, path, quiet, stop, hand, onTake } = usePlayedScreen(transport, on, { field, pick, id: "home", steps: loop.steps, opening: ".composer", frame, onEnd: loop.end });
  return (
    <div className="app home" ref={frame} data-again={loop.round > 0 ? "" : undefined} data-ending={loop.ending && quiet ? "" : undefined} onPointerDownCapture={stop} onFocusCapture={stop}>
      <div className="main">
        <div className="hm">
          <h2>{greeting(name)}</h2>
          <div className="gk">
            <ComposerBox composer={composer} field={field} label="Ask the agent" placeholder="Ask anything, or describe a task" hand={hand} onTake={onTake} />
            <ToolHint active={!composer.text && !composer.card} />
            <SuggestionRow composer={composer} path={path} />
            <div className="slot"><DraftCard composer={composer} path={path} quiet={quiet} /></div>
            <Status composer={composer} quiet={quiet} />
          </div>
          {asked.length > 0 ? (
            <section className="made" aria-label="What you asked for">
              {drawn.views.filter(({ id }) => asked.includes(id)).reverse().map((view) => (
                <ViewCard key={view.id} view={view} asked onRetry={() => { drawn.retry(view.id); }} onContinue={() => { onContinue(view); }} />
              ))}
            </section>
          ) : null}
          <Feed transport={localTransport} agent={agent} onAllow={(limit, how) => {
            void agent.allow(limit);
            if (how) limits.current?.focus({ focusVisible: how === "keyboard" });
          }} />
          <Alone agent={agent} heading={limits} />
          <section id="done" className="done" aria-labelledby={doneId}>
            <div className="feed-head">
              <h3 id={doneId} className="feed-h">Done today <span>{count}</span></h3>
              <InfoTip label="About this list">This demo uses sample data. Nothing was really sent, booked or bought.</InfoTip>
            </div>
            {done.length > 0 ? (
              <ol className="recs" aria-labelledby={doneId}>
                {done.map((entry) => <RecordLine key={entry.id} entry={entry} {...(entry.kind === "alone" && { onUndo: () => { void agent.undo(entry); } })} />)}
              </ol>
            ) : <p className="feed-none">No completed tasks yet.</p>}
          </section>
        </div>
      </div>
      <AgentSide count={count} />
    </div>
  );
}
