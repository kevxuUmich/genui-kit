import type { JsonObject } from "genui-kit";
import { fetchTransport, useComposer, type Attached, type Composer, type Transport } from "genui-kit/react";
import { useState, type ReactElement } from "react";
import config from "./genui.config";
import { localTransport } from "./local-route";
import { CardFrame } from "./screens/CardFrame";
import { ACTIONS, display, fieldLabel, labelOf, shown } from "./screens/fields";
import { demoTransport } from "./transport";

type Entry = { kind: "message"; text: string; suggested: string | null } | { kind: "ran"; action: string; fields: JsonObject };

const PAGE = demoTransport(fetchTransport("/api/genui"), localTransport);
const WHO = { org: "demo", user: "visitor" };

function withThread(base: Transport, add: (entry: Entry) => void): Transport {
  return {
    ...base,
    run: async (request, o) => {
      const answer = await base.run(request, o);
      if (answer.ok) add({ kind: "ran", action: request.action, fields: request.fields });
      return answer;
    },
  };
}

function Suggestion({ composer }: { composer: Composer }): ReactElement | null {
  const { ui } = composer;
  if (ui.kind !== "choose") return null;
  return (
    <div className="chips" role="group" aria-label="Which did you mean?">
      {ui.options.map((action) => (
        <button key={action} type="button" onClick={() => { composer.force(action); }}>{labelOf(action)}</button>
      ))}
    </div>
  );
}

function Line({ composer }: { composer: Composer }): ReactElement {
  const { line } = composer;
  if (!line) return <p className="line">Nothing decided yet.</p>;
  const model = line.model === null || line.model === line.source ? "" : ` (${line.model})`;
  return (
    <p className="line">
      {line.action} · {line.p1.toFixed(2)} · margin {line.margin.toFixed(2)} · {line.source}{model}{line.stale ? " · deciding" : ""}
    </p>
  );
}

function summary(action: string, fields: JsonObject): string {
  const values = shown(fields);
  return Object.keys(ACTIONS[action]?.fields ?? {})
    .flatMap((name) => (Object.hasOwn(values, name) ? [`${fieldLabel(action, name)}: ${display(values[name])}`] : []))
    .join(" · ");
}

function Thread({ entries }: { entries: Entry[] }): ReactElement | null {
  if (entries.length === 0) return null;
  return (
    <ol className="thread" aria-label="Thread">
      {entries.map((entry, index) => (
        <li key={index}>
          {entry.kind === "message" ? entry.text : `${labelOf(entry.action)}: nothing was sent, because no app stands behind this page.`}
          {entry.kind === "message" && entry.suggested ? <small>Suggested to the agent: {labelOf(entry.suggested)}</small> : null}
          {entry.kind === "ran" ? <small>{summary(entry.action, entry.fields)}</small> : null}
        </li>
      ))}
    </ol>
  );
}

export function App(): ReactElement {
  const [entries, setEntries] = useState<Entry[]>([]);
  const add = (entry: Entry) => {
    setEntries((list) => [...list, entry]);
  };
  const [transport] = useState(() => withThread(PAGE, add));
  const onSend = (text: string, attached: Attached | null) => {
    add({ kind: "message", text, suggested: attached?.action ?? null });
  };
  const composer = useComposer({ config, transport, who: WHO, onSend });
  const ghost = composer.ui.kind === "ghost" ? composer.ui.action : null;
  return (
    <main>
      <h1>genui-kit</h1>
      <textarea aria-label="Message" value={composer.text} maxLength={300} placeholder="Type what you want done" onChange={(event) => { composer.setText(event.target.value); }} onKeyDown={composer.onKeyDown} />
      <p className="ghost" role="status">{ghost ? <>{labelOf(ghost)} <kbd>Tab</kbd></> : null}</p>
      <Suggestion composer={composer} />
      {composer.card ? <CardFrame view={composer.card} composer={composer} size="card" /> : null}
      <Line composer={composer} />
      <p className="note">When the route is live, what you type is sent to TypeSafe and Anthropic to decide and fill the card.</p>
      <Thread entries={entries} />
    </main>
  );
}
