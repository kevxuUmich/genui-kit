import { groups, library, pageUrl, type Entry } from "../../../demo/library";
import { AgentMark } from "../../../demo/src/screens/AgentMark";
import { Avatar } from "../../../demo/src/screens/Settings";
import { Sample } from "./sample";

function Miniature({ item }: { item: Entry }) {
  if (item.id === "typography") return <span className="letter-sample">Aa<span>0123</span></span>;
  if (item.id === "colors") return <div className="strips">{["--mail", "--team-chat", "--calendar", "--time-off", "--tracker"].map((name) =>
    <i key={name} style={{ background: `var(${name})` }} />)}</div>;
  if (item.id === "rounding" || item.id === "elevation") return <div className="corners">
    {["xs", "md", "full"].map((radius) => <i key={radius} style={{ borderRadius: item.id === "rounding" ? `var(--radius-${radius})` : "var(--radius-md)" }} />)}
  </div>;
  if (item.id === "motion") return <div className="curve"><svg width="124" height="70" viewBox="0 0 100 54">
    <path d="M0 52 C23 2 32 2 100 2" stroke="currentColor" strokeWidth="1.5" fill="none" /><circle cx="23" cy="14" r="3.5" />
  </svg></div>;
  if (item.id === "settings") return <div className="cluster"><Avatar name="Dana" /> Display name</div>;
  if (item.id === "agent-home") return <div className="cluster"><AgentMark /> Good morning</div>;
  const part = item.id === "chat-assistant" ? library.find((entry) => entry.id === "composer") ?? item : item;
  return <Sample item={part} state={part.states[0] ?? ""} size="card" />;
}

export function Gallery() {
  return (
    <main className="catalog">
      {Object.entries(groups).map(([group, title]) => <section key={group}>
        <h2>{title}</h2>
        <div className="tiles">
          {library.filter((item) => item.group === group).map((item) => (
            <div className="tile" key={item.id} data-name={item.id} data-group={group}>
              <div className="mini" inert aria-hidden="true"><div className="mini-content"><Miniature item={item} /></div></div>
              <a href={pageUrl(item)} target="_top">{item.title}<span aria-hidden="true">↗</span></a>
            </div>
          ))}
        </div>
      </section>)}
    </main>
  );
}
