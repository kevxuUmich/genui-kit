import type { Attached } from "genui-kit/react";
import { Fragment, useRef, useState, type ReactElement } from "react";
import { CHAT_SCENE } from "../scenes/script";
import type { DemoTransport } from "../transport";
import { ActionIcon } from "./ActionIcon";
import { ComposerBox, Slot, Status } from "./Composer";
import { DecisionLine } from "./DecisionLine";
import { labelOf } from "./fields";
import { Panel } from "./Panel";
import { RecordLine, ranEntry, type Entry } from "./Record";
import { Suggestions } from "./Suggestions";
import { useLoop, type Loop } from "../scenes/use-scene";
import { usePlayedScreen } from "./use-screen";
import { useWide } from "./use-wide";
import type { Ran } from "./watch";
import { ChatRail, History, Reply, TopBar } from "./Wireframe";

type Said = ({ kind: "message"; text: string; attached: Attached | null } | { kind: "record"; entry: Entry }) & { id: number };

function Message({ text, attached }: { text: string; attached: Attached | null }): ReactElement {
  return (
    <li className="ub">
      <p>{text}</p>
      {attached ? (
        <span className="sg">
          <ActionIcon action={attached.action} />
          {attached.chosenBy === "person" ? "Your choice" : "Suggested"}: {labelOf(attached.action)}
        </span>
      ) : null}
    </li>
  );
}

export function ChatAssistant({ transport }: { transport: DemoTransport }): ReactElement {
  const loop = useLoop("chat");
  return (
    <section className="screen" aria-labelledby="chat-h">
      <div className="wrap">
        <header className="cap">
          <h2 id="chat-h">A chat assistant</h2>
          <p>While you type, the card for what you mean appears above the composer. Enter opens it and fills it in, and where there is room the panel beside the thread shows the whole picture. Enter again confirms it.</p>
        </header>
        <ChatBody key={loop.round} page={transport} loop={loop} />
      </div>
    </section>
  );
}

function ChatBody({ page, loop }: { page: DemoTransport; loop: Loop }): ReactElement {
  const [thread, setThread] = useState<Said[]>([]);
  const on = {
    ran: ({ action, fields }: Ran) => { setThread((list) => [...list, { kind: "record", entry: ranEntry(action, fields), id: list.length }]); },
    sent: (text: string, attached: Attached | null) => { setThread((list) => [...list, { kind: "message", text, attached, id: list.length }]); },
  };
  const frame = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const { composer, path, quiet, stop, hand, onTake } = usePlayedScreen(page, on, { id: "chat", steps: CHAT_SCENE, opening: ".dock", frame, onEnd: loop.end });
  const wide = useWide();
  const stage = composer.card?.stage;
  const held = stage === "open" || stage === "failed" ? composer.card : null;
  return (
    <>
      <div className="app chat" ref={frame} data-again={loop.round > 0 ? "" : undefined} data-ending={loop.ending && quiet ? "" : undefined} onPointerDownCapture={stop} onFocusCapture={stop}>
        <ChatRail />
        <div className="main">
          <TopBar />
          <div className="thread">
            <div className="thread-in">
              <History />
              {thread.length > 0 ? (
                <ol className="said" aria-label="Thread">
                  {thread.map((item) => (item.kind === "message" ? (
                    <Fragment key={item.id}>
                      <Message text={item.text} attached={item.attached} />
                      <Reply />
                    </Fragment>
                  ) : (
                    <RecordLine key={item.id} entry={item.entry} />
                  )))}
                </ol>
              ) : null}
              <Slot composer={composer} quiet={quiet} />
            </div>
          </div>
          <div className="dock">
            <div className="gk">
              <ComposerBox composer={composer} field={field} label="Message the assistant" placeholder="Message the assistant" tools={2} onTake={onTake} />
              <DecisionLine line={composer.line} ui={composer.ui} path={path} />
              <Status composer={composer} quiet={quiet} />
            </div>
          </div>
        </div>
        {wide ? <Panel view={held} composer={composer} quiet={quiet} /> : null}
      </div>
      <Suggestions onPick={(text) => { hand(text); field.current?.focus(); }} />
    </>
  );
}
