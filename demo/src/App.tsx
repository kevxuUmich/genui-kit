import { isJsonObject, type GenuiConfig, type JsonObject, type JsonValue } from "genui-kit";
import { FieldPreview, fetchTransport, useComposer, type Attached, type CardView, type Composer, type Transport } from "genui-kit/react";
import { useState, type ReactElement } from "react";
import config from "./genui.config";
import { localTransport } from "./local-route";
import { demoTransport } from "./transport";

type Entry = { kind: "message"; text: string; suggested: string | null } | { kind: "ran"; action: string; fields: JsonObject };

const PAGE = demoTransport(fetchTransport("/api/genui"), localTransport);
const WHO = { org: "demo", user: "visitor" };
const ACTIONS: GenuiConfig["actions"] = config.actions;
const PARTS = { name: "name", account: "account", rows: "rows", row: "row", label: "label", value: "value" };

const labelOf = (action: string) => ACTIONS[action]?.label ?? action;
const fieldLabel = (action: string, field: string) => ACTIONS[action]?.fields[field]?.label ?? field;

function schemaOf(action: string): JsonObject {
  const fields = ACTIONS[action]?.fields ?? {};
  return { type: "object", properties: Object.fromEntries(Object.entries(fields).map(([name, field]) => [name, { title: field.label }])) };
}

function display(value: JsonValue | undefined): string {
  if (value === undefined || value === null) return "";
  if (Array.isArray(value)) return value.map(display).filter(Boolean).join(", ");
  if (!isJsonObject(value)) return String(value);
  if (typeof value.label === "string") return value.label;
  if (typeof value.dateTime === "string") return value.dateTime.replace("T", " ");
  return JSON.stringify(value);
}

const shown = (fields: JsonObject): JsonObject =>
  Object.fromEntries(Object.entries(fields).flatMap(([name, value]) => (display(value) ? [[name, display(value)]] : [])));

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

function Picks({ view, composer }: { view: CardView; composer: Composer }): ReactElement[] {
  return view.picks.map((pick) => (
    <div key={pick.field} className="chips" role="group" aria-label={`${fieldLabel(view.action, pick.field)}: which "${pick.query}"?`}>
      {pick.candidates.map((candidate) => (
        <button key={candidate.id} type="button" onClick={() => { composer.pick(pick.field, candidate); }}>
          {candidate.label} <small>{candidate.detail}</small>
        </button>
      ))}
    </div>
  ));
}

function Offer({ view, composer }: { view: CardView; composer: Composer }): ReactElement | null {
  const { offer } = view;
  if (offer === null) return null;
  return (
    <div className="chips" role="group" aria-label="Or">
      <button type="button" onClick={() => { composer.force(offer); }}>{labelOf(offer)}</button>
    </div>
  );
}

function Card({ view, composer }: { view: CardView; composer: Composer }): ReactElement {
  const open = view.stage === "open" || view.stage === "failed";
  return (
    <div className="card">
      <FieldPreview toolName={view.label} schema={schemaOf(view.action)} args={shown(view.props.fields)} account={view.account} classNames={PARTS} />
      <Offer view={view} composer={composer} />
      <Picks view={view} composer={composer} />
      {open && view.missing.length > 0 ? <p className="note">Still to fill: {view.missing.map((field) => fieldLabel(view.action, field)).join(", ")}</p> : null}
      {view.error ? <p role="alert">{view.error}</p> : null}
      <div className="actions">
        {view.stage === "shown" ? <button type="button" onClick={composer.review}>Open</button> : null}
        {open ? <button type="button" disabled={!view.canConfirm} onClick={composer.confirm}>{labelOf(view.action)}</button> : null}
        {view.stage === "done" ? null : <button type="button" onClick={composer.sendToAgent}>Send to agent</button>}
        {view.stage === "running" ? null : <button type="button" onClick={composer.dismiss}>Dismiss</button>}
      </div>
    </div>
  );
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
      {composer.card ? <Card view={composer.card} composer={composer} /> : null}
      <Line composer={composer} />
      <p className="note">When the route is live, what you type is sent to TypeSafe and Anthropic to decide and fill the card.</p>
      <Thread entries={entries} />
    </main>
  );
}
