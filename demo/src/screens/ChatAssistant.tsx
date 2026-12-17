import type { Attached } from "genui-kit/react";
import { Fragment, useRef, useState, type ReactElement } from "react";
import type { DemoTransport } from "../transport";
import { ActionIcon } from "./ActionIcon";
import { ComposerBox, Slot, Status } from "./Composer";
import { DecisionLine } from "./DecisionLine";
import { labelOf } from "./fields";
import { Panel } from "./Panel";
import { RecordLine, ranEntry, type Entry } from "./Record";
import { Suggestions } from "./Suggestions";
import { useScreen } from "./use-screen";
import { useWide } from "./use-wide";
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
  const [thread, setThread] = useState<Said[]>([]);
  const { composer, path } = useScreen(transport, {
    ran: ({ action, fields }) => { setThread((list) => [...list, { kind: "record", entry: ranEntry(action, fields), id: list.length }]); },
    sent: (text, attached) => { setThread((list) => [...list, { kind: "message", text, attached, id: list.length }]); },
  });
  const wide = useWide();
  const field = useRef<HTMLTextAreaElement>(null);
  const stage = composer.card?.stage;
  const held = stage === "open" || stage === "failed" ? composer.card : null;
  return (
    <section className="screen" aria-labelledby="chat-h">
      <div className="wrap">
        <header className="cap">
          <h2 id="chat-h">A chat assistant</h2>
          <p>While you type, the card for what you mean appears above the composer. Enter opens it and fills it in, and where there is room the panel beside the thread shows the whole picture. Enter again confirms it.</p>
        </header>
        <div className="app chat">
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
                <Slot composer={composer} />
              </div>
            </div>
            <div className="dock">
              <div className="gk">
                <ComposerBox composer={composer} field={field} label="Message the assistant" placeholder="Message the assistant" tools={2} />
                <DecisionLine line={composer.line} ui={composer.ui} path={path} />
                <Status composer={composer} />
              </div>
            </div>
          </div>
          {wide ? <Panel view={held} composer={composer} /> : null}
        </div>
        <Suggestions onPick={(text) => { composer.setText(text); field.current?.focus(); }} />
      </div>
    </section>
  );
}
