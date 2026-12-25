import type { Attached, Generated, GeneratedViews } from "@kevinxu-cmd/genui-kit/react";
import { useImperativeHandle, useRef, useState, type ReactElement, type RefObject } from "react";
import type { DemoTransport } from "../transport";
import { latestOf } from "../views/latest";
import { ViewCard } from "../views/ViewCard";
import { ActionIcon } from "./ActionIcon";
import { ComposerBox, DraftCard, SuggestionRow, Status } from "./Composer";
import { labelOf } from "./fields";
import { Panel } from "./Panel";
import { RecordLine, ranEntry, withUndo, type Entry } from "./Record";
import { useLoop, type Loop } from "../scenes/use-scene";
import { usePlayedScreen, type PickExample } from "./use-screen";
import { useWide } from "./use-wide";
import type { Ran } from "./watch";
import { reviewFiles } from "../data/files";

type Said = ({ kind: "message"; text: string; attached: Attached | null } | { kind: "record"; action: string; entry: Entry } | { kind: "view"; view: string; text: string }) & { id: number };
export type OpenView = (view: Generated) => void;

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

function Asked({ text, view, onRetry }: { text: string; view: Generated | undefined; onRetry: () => void }): ReactElement {
  return (
    <>
      <Message text={text} attached={null} />
      {view && view.status !== "none" ? <li><ViewCard view={view} onRetry={onRetry} /></li> : null}
    </>
  );
}

type Props = { transport: DemoTransport; drawn: GeneratedViews; pick: RefObject<PickExample | null>; open: RefObject<OpenView | null> };

export function ChatAssistant(props: Props): ReactElement {
  const loop = useLoop("chat");
  return (
    <section id="chat" aria-label="A chat assistant">
      <ChatBody key={loop.round} {...props} loop={loop} />
    </section>
  );
}

function ChatBody({ transport, drawn, pick, open, loop }: Props & { loop: Loop }): ReactElement {
  const [thread, setThread] = useState<Said[]>([]);
  const asked = thread.flatMap((item) => (item.kind === "view" ? [item.view] : []));
  const show = (view: string, text: string) => { setThread((list) => [...list, { kind: "view", view, text, id: list.length }]); };
  const on = {
    ran: ({ action, fields, key }: Ran) => { setThread((list) => [...list, { kind: "record", action, entry: ranEntry(action, fields, key), id: list.length }]); },
    undone: (key: string) => { setThread((list) => list.map((item) => (item.kind === "record" ? { ...item, entry: withUndo(item.entry, key, "undone") } : item))); },
    sent: (text: string, attached: Attached | null) => {
      if (attached) setThread((list) => [...list, { kind: "message", text, attached, id: list.length }]);
      else show(drawn.generate(text, latestOf(drawn.views, asked)), text);
    },
  };
  const frame = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const { composer, path, quiet, stop, hand, onTake } = usePlayedScreen(transport, on, { field, pick, id: "chat", steps: loop.steps, opening: ".dock", frame, onEnd: loop.end });
  useImperativeHandle(open, () => (view: Generated) => {
    onTake?.("");
    if (!asked.includes(view.id)) show(view.id, view.text);
    field.current?.focus();
  });
  const wide = useWide();
  const stage = composer.card?.stage;
  const planning = stage === "shown" && (composer.card?.action === "create_event" || composer.card?.runsAlone);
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
                  {thread.map((item) => {
                    if (item.kind === "message") return <Message key={item.id} text={item.text} attached={item.attached} />;
                    if (item.kind === "record") return <RecordLine key={item.id} entry={item.entry} />;
                    return <Asked key={item.id} text={item.text} view={drawn.views.find(({ id }) => id === item.view)} onRetry={() => { drawn.retry(item.view); }} />;
                  })}
                </ol>
              ) : null}
            </div>
          </div>
          <div className="slot"><DraftCard composer={composer} path={path} quiet={quiet} /></div>
        </div>
        <div className="dock">
          <div className="gk">
            <ComposerBox composer={composer} field={field} label="Message the assistant" placeholder="Reply" hand={hand} onTake={onTake} />
            {!composer.line || composer.card ? <span className="pv-note">This demo uses sample data. Actions are simulated.</span> : null}
            <SuggestionRow composer={composer} path={path} />
            <Status composer={composer} quiet={quiet} />
          </div>
        </div>
      </div>
      {wide ? <Panel actions={thread.flatMap((item) => item.kind === "record" ? [item.action] : [])} view={held} composer={composer} quiet={quiet} /> : null}
    </div>
  );
}
