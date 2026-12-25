import { useRef, useState } from "react";
import type { Entry } from "../../../demo/library";
import { sceneTransport } from "../../../demo/src/scenes/use-scene";
import { AgentMark } from "../../../demo/src/screens/AgentMark";
import { ActionIcon } from "../../../demo/src/screens/ActionIcon";
import { icons, SymbolIcon, Mark } from "../../../demo/src/screens/Symbol";
import { ComposerBox, DraftCard, SuggestionRow } from "../../../demo/src/screens/Composer";
import { Suggestions } from "../../../demo/src/screens/Suggestions";
import { AgentSide } from "../../../demo/src/screens/Details";
import { Feed } from "../../../demo/src/screens/Feed";
import { Agenda } from "../../../demo/src/screens/Agenda";
import { Avatar } from "../../../demo/src/screens/Settings";
import { Sidebar } from "../../../demo/src/screens/Sidebar";
import { RecordLine, ranEntry, sentEntry } from "../../../demo/src/screens/Record";
import { EXAMPLES, type Pickable } from "../../../demo/src/screens/phrases";
import { useAgent } from "../../../demo/src/screens/use-agent";
import { useScreen } from "../../../demo/src/screens/use-screen";
import { viewFixture } from "../../../demo/src/views/fixture";
import { ViewCard } from "../../../demo/src/views/ViewCard";
import { sampleTransport, useExample } from "./use-example";
import { Draft } from "./draft";
import { Foundation } from "./foundation";

function ComposerSample({ state, id }: { state: string; id: string }) {
  const field = useRef<HTMLTextAreaElement>(null);
  const [result, setResult] = useState("");
  const { composer, path } = useScreen(sampleTransport, {
    ran: ({ action }) => { setResult(`${action} completed locally`); },
    undone: () => { setResult("Undone"); },
    sent: (message) => { setResult(`Sent to the sample agent: ${message}`); },
  });
  useExample(composer, state);
  const hand = ({ text, action }: Pickable) => { if (action) composer.force(action); composer.setText(text); };
  return (
    <div className="gk">
      {id === "suggestions" && state === "search" && <Suggestions search onPick={hand} />}
      <DraftCard composer={composer} path={path} quiet={false} />
      <ComposerBox composer={composer} label="Ask the agent" placeholder="Ask anything, or describe a task" field={field} hand={hand} />
      <SuggestionRow composer={composer} path={path} />
      {result && <output>{result}</output>}
    </div>
  );
}

function Navigation({ state }: { state: string }) {
  const [dark, setDark] = useState(document.documentElement.dataset.preview === "dark");
  const [closed, collapse] = useState(state === "collapsed");
  const [choice, choose] = useState("");
  return (
    <div className="nav-example" style={{ colorScheme: dark ? "dark" : "light" }}>
      {closed ? <button className="icon-btn" type="button" title="Expand sidebar" onClick={() => { collapse(false); }}><SymbolIcon name="sidebar" /></button> :
        <Sidebar profile="" dark={dark} setTheme={(theme) => { setDark(theme === "Dark"); }} current={location.hash || "#home"} onCollapse={() => { collapse(true); }}
          onPick={({ text }) => { choose(text); }} onSettings={() => { location.assign("/preview/settings"); }} />}
      {choice && <output>{choice}</output>}
    </div>
  );
}

function Buttons({ disabled }: { disabled: boolean }) {
  const [action, choose] = useState("");
  return <div className="cluster">
    {["primary", "outline", "ghost"].map((kind, i) => <button type="button" className="btn" key={kind} disabled={disabled} data-kind={kind}
      onClick={(e) => { choose(e.currentTarget.innerText); }}>{["Review", "Send to agent", "Dismiss"][i]}</button>)}
    <button type="button" className="icon-btn" disabled={disabled} title="Search" onClick={() => { choose("Search"); }}><SymbolIcon name="search" /></button>
    {action && <output>{action} selected</output>}
  </div>;
}

function ViewSample({ state }: { state: string }) {
  const [name, show] = useState(state);
  return <ViewCard view={viewFixture(name)} asked onRetry={() => { show("charts"); }} />;
}

function FeedSample() {
  const agent = useAgent();
  return <Feed transport={sceneTransport} agent={agent} onAllow={(limit) => { void agent.allow(limit); }} />;
}

export function Sample({ item, state, size }: { item: Entry; state: string; size: "card" | "panel" }) {
  const { id, group } = item;
  if (group === "foundations") return <Foundation id={id} />;
  if (id === "icons") return <div className="cluster"><Mark />{icons.map((name) => <span key={name} title={name}><SymbolIcon name={name} /></span>)}</div>;
  if (id === "action-icons") return <div className="cluster">{EXAMPLES.map(({ action, tool }) =>
    <span key={action} data-tool={action} title={tool}><ActionIcon action={action} /></span>)}</div>;
  if (id === "agent-mark") return <div className="cluster"><AgentMark /></div>;
  if (id === "avatars") return <div className="cluster"><Avatar name={state === "profile" ? "Dana" : ""} /></div>;
  if (id === "buttons") return <Buttons disabled={state === "disabled"} />;
  if (id === "agenda") return <Agenda moved={null} held={false} />;
  if (id === "details") return <AgentSide count={state === "active" ? 3 : 0} />;
  if (id === "feed") return <FeedSample />;
  if (id === "view") return <ViewSample key={state} state={state} />;
  if (id === "sidebar") return <Navigation state={state} />;
  if (id === "record") return <ol className="recs"><RecordLine entry={state === "sent" ? sentEntry(EXAMPLES[0].text, null) : ranEntry("send_email", { subject: "Q3 deck" }, "sample")} /></ol>;
  if (["composer", "suggestions", "decision-line", "pills"].includes(id)) return <ComposerSample state={state} id={id} />;
  return <Draft id={id} size={size} state={state} />;
}
