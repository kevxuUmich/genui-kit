import { useState } from "react";
import tokens from "../../../demo/src/tokens.css?raw";

const keys = [...new Set([...tokens.matchAll(/^\s*(--[\w-]+):/gmu)].map((match) => match[1] ?? ""))];
export const colors = keys.filter((name) => !/^--(?:radius-|shade|shadow-|ease|sans|mono|(?:venmo|robinhood|amazon|github)$)/u.test(name));
const radius = keys.filter((name) => name.startsWith("--radius-"));

function Motion() {
  const [active, play] = useState(false);
  return <div className="motion-demo">
    <div><span data-active={active} /></div>
    <button type="button" className="btn" data-kind="outline" onClick={() => { play(!active); }}>Play transition</button>
  </div>;
}

export function Foundation({ id }: { id: string }) {
  if (id === "typography") return <div className="specimens lettering">
    <div><small>ABC Diatype</small><div contentEditable suppressContentEditableWarning spellCheck={false}>Draft a reply to Nora</div></div>
    <div><small>Regular · Medium · Bold</small><div>Aa 0123<span>Aa 0123</span><b>Aa 0123</b></div></div>
    <div><small>ABC Diatype Mono</small><code>mail_send(“Q3 deck”)</code></div>
  </div>;
  if (id === "motion") return <div className="specimens"><Motion /></div>;
  if (id === "elevation") return <div className="specimens surfaces">
    {keys.filter((name) => /^--(?:shade|shadow-)/u.test(name)).map((name) => <div key={name}>
      <i style={{ boxShadow: name.startsWith("--shadow-") ? `var(${name})` : `0 4px 14px var(${name})` }} /><code>{name}</code>
    </div>)}
  </div>;
  if (id === "rounding") return <div className="specimens surfaces">
    {radius.map((name) => <div key={name}><i style={{ borderRadius: `var(${name})` }} /><code>{name}</code></div>)}
  </div>;
  return <div className="specimens colors">
    {colors.map((name) => <div key={name}><i style={{ background: `var(${name})` }} /><code>{name}</code></div>)}
  </div>;
}
