import { DesktopIcon, MobileIcon, ResetIcon, OpenInNewWindowIcon, Half2Icon, CursorArrowIcon } from "@radix-ui/react-icons";
import { useTheme } from "next-themes";
import { useRef, useState } from "react";
import { findEntry, statesOf } from "../../../demo/library";
import { REPO } from "@/lib/site";
import { useFrame } from "./use-frame";

export function Library({ path }: { path: string }) {
  const id = path.split("/").at(-1)?.replace(/\.mdx$/u, "") ?? "";
  const gallery = id === "index";
  const item = gallery ? null : findEntry(id);
  const states = item ? statesOf(item) : [];
  const [state, select] = useState(states[0] ?? "");
  const [size, resize] = useState("card");
  const [phone, narrow] = useState(false);
  const [invert, flip] = useState(false);
  const [inspect, highlight] = useState(false);
  const [revision, refresh] = useState(0);
  const { resolvedTheme } = useTheme();
  const theme = (resolvedTheme === "dark") !== invert ? "dark" : "light";
  const screen = item?.group === "screens";
  const name = item?.id ?? "overview";
  const query = new URLSearchParams({ theme, size, state, inspect: String(inspect) });
  const src = `/preview/${name}?${query.toString()}`;
  const frame = useRef<HTMLIFrameElement>(null);
  const key = `${src}-${String(revision)}`;
  const { height, scale } = useFrame(frame, screen && !phone, key);
  const title = item?.title ?? "Design system";
  return (
    <div className="not-prose library" data-gallery={gallery}>
      {item && <div className="library-bar">
        {states.length > 0 && <select aria-label="Preview state" value={state} onChange={(e) => { select(e.target.value); }}>
          {states.map((s) => <option key={s} value={s}>{s.charAt(0).toUpperCase() + s.slice(1)}</option>)}
        </select>}
        {(item.group === "look-alikes" || id === "card-frame") && ["card", "panel"].map((s) =>
          <button type="button" key={s} aria-pressed={s === size} onClick={() => { resize(s); }}>{s === "card" ? "Card" : "Panel"}</button>)}
        <div className="library-tools">
          {screen && <button type="button" title="Inspect components" aria-pressed={inspect} onClick={() => { highlight(!inspect); }}><CursorArrowIcon /></button>}
          <button type="button" title="Phone width" aria-pressed={phone} onClick={() => { narrow(!phone); }}>{phone ? <MobileIcon /> : <DesktopIcon />}</button>
          <button type="button" title="Switch preview theme" aria-pressed={invert} onClick={() => { flip(!invert); }}><Half2Icon /></button>
          <button type="button" title="Reset" onClick={() => { refresh(revision + 1); }}><ResetIcon /></button>
          <a title="Open preview" href={src} target="_blank" rel="noreferrer"><OpenInNewWindowIcon /></a>
        </div>
      </div>}
      <div className="library-viewport" style={{ height: screen ? (phone ? 700 : 832 * scale) : height }}>
        <iframe key={key} ref={frame} title={`${title} preview`} src={src}
          style={{ width: phone ? "min(100%, 375px)" : screen ? 1280 : "100%", height: screen && !phone ? 832 : "100%", transform: `scale(${String(scale)})` }} />
      </div>
      {item && <div className="library-links">
        <a href={`${REPO}/blob/main/demo/${item.source}`}>Source <OpenInNewWindowIcon /></a>
        {import.meta.env.DEV && <button type="button" onClick={() => { void fetch(`/__open-in-editor?file=${encodeURIComponent(`../demo/${item.source}`)}`); }}>Edit locally</button>}
      </div>}
    </div>
  );
}
