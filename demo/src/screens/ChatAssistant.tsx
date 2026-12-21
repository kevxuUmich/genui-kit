import type { Attached } from "genui-kit/react";
import { useRef, useState, type ReactElement, type RefObject } from "react";
import type { DemoTransport } from "../transport";
import { ActionIcon } from "./ActionIcon";
import { ComposerBox, Slot, Status } from "./Composer";
import { DecisionLine } from "./DecisionLine";
import { labelOf } from "./fields";
import { Panel } from "./Panel";
import { RecordLine, ranEntry, type Entry } from "./Record";
import { useLoop, type Loop } from "../scenes/use-scene";
import { usePlayedScreen, type PickExample } from "./use-screen";
import { useWide } from "./use-wide";
import type { Ran } from "./watch";
import { reviewFiles } from "../data/files";

type Said = ({ kind: "message"; text: string; attached: Attached | null } | { kind: "record"; action: string; entry: Entry }) & { id: number };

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

function Review(): ReactElement {
  return (
    <>
      <div className="ub"><p>Which files should I share with Dana for the Q3 review?</p></div>
      <div className="reply">
        I found two files in <strong>{reviewFiles[0]?.detail}</strong>.
        <table aria-label="Q3 review files">
          <thead><tr><th>File</th><th>Format</th></tr></thead>
          <tbody>
            {reviewFiles.map(({ id, label }) => (
              <tr key={id}><td>{label}</td><td>{label.split(".").at(-1)?.toUpperCase()}</td></tr>
            ))}
          </tbody>
        </table>
        <strong>Send the deck first.</strong> Dana can follow along with the slides on Friday. Include the notes if she wants to review the details ahead of time.
      </div>
    </>
  );
}

type Props = { transport: DemoTransport; pick: RefObject<PickExample | null> };

export function ChatAssistant(props: Props): ReactElement {
  const loop = useLoop("chat");
  return (
    <section id="chat" aria-label="A chat assistant">
      <ChatBody key={loop.round} {...props} loop={loop} />
    </section>
  );
}

function ChatBody({ transport, pick, loop }: Props & { loop: Loop }): ReactElement {
  const [thread, setThread] = useState<Said[]>([]);
  const on = {
    ran: ({ action, fields }: Ran) => { setThread((list) => [...list, { kind: "record", action, entry: ranEntry(action, fields), id: list.length }]); },
    sent: (text: string, attached: Attached | null) => { setThread((list) => [...list, { kind: "message", text, attached, id: list.length }]); },
  };
  const frame = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const { composer, path, quiet, stop, hand, onTake } = usePlayedScreen(transport, on, { field, pick, id: "chat", steps: loop.steps, opening: ".dock", frame, onEnd: loop.end });
  const wide = useWide();
  const stage = composer.card?.stage;
  const planning = stage === "shown" && composer.card?.action === "create_event";
  const held = planning || stage === "open" || stage === "failed" ? composer.card : null;
  return (
    <div className="app chat" ref={frame} data-again={loop.round > 0 ? "" : undefined} data-ending={loop.ending && quiet ? "" : undefined} onPointerDownCapture={stop} onFocusCapture={stop}>
      <div className="main">
        <div className="stage">
          <div className="thread">
            <div className="thread-in">
              <Review />
              {thread.length > 0 ? (
                <ol className="said" aria-label="Thread">
                  {thread.map((item) => (item.kind === "message" ? (
                    <Message key={item.id} text={item.text} attached={item.attached} />
                  ) : (
                    <RecordLine key={item.id} entry={item.entry} />
                  )))}
                </ol>
              ) : null}
            </div>
          </div>
          <div className="slot"><Slot composer={composer} quiet={quiet} /></div>
        </div>
        <div className="dock">
          <div className="gk">
            <ComposerBox composer={composer} field={field} label="Message the assistant" placeholder="Reply" hand={hand} onTake={onTake} />
            {!composer.line ? <span className="pv-note">This demo uses sample data. Actions are simulated.</span> : null}
            <DecisionLine line={composer.line} ui={composer.ui} path={path} />
            <Status composer={composer} quiet={quiet} />
          </div>
        </div>
      </div>
      {wide ? <Panel actions={thread.flatMap((item) => item.kind === "record" ? [item.action] : [])} view={held} composer={composer} quiet={quiet} /> : null}
    </div>
  );
}
