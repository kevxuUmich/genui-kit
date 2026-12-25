import { useGenerated, type ViewTransport } from "@kevinxu-cmd/genui-kit/react";
import { portraitFor } from "./portraits";
import { useRef, type CSSProperties, type ReactElement } from "react";
import { PauseControl } from "./scenes/PauseControl";
import { AgentHome } from "./screens/AgentHome";
import { ChatAssistant, type OpenView } from "./screens/ChatAssistant";
import { Settings } from "./screens/Settings";
import { Sidebar } from "./screens/Sidebar";
import { SymbolIcon } from "./screens/Symbol";
import type { Pickable } from "./screens/phrases";
import type { PickExample } from "./screens/use-screen";
import { usePreference, useProfile, useWorkspace } from "./screens/use-workspace";
import type { DemoTransport } from "./transport";

type Props = { transport: DemoTransport; viewer: ViewTransport; start?: "#home" | "#chat" };

export function App({ transport, viewer, start }: Props): ReactElement {
  const { current, chat, openChat } = useWorkspace(start);
  const drawn = useGenerated({ transport: viewer });
  const [rail, setRail] = usePreference("genui-kit.sidebar", (value) => value === "collapsed" ? value : "expanded");
  const preferences = useProfile();
  const drawer = useRef<HTMLDialogElement>(null);
  const settings = useRef<HTMLDialogElement>(null);
  const homePick = useRef<PickExample>(null);
  const chatPick = useRef<PickExample>(null);
  const chatView = useRef<OpenView>(null);
  const navigation = {
    current,
    profile: preferences.profile,
    dark: preferences.dark,
    setTheme: preferences.setTheme,
    onPick: (example: Pickable) => {
      if (!chat && current !== "#home") window.location.hash = "home";
      (chat ? chatPick : homePick).current?.(example);
    },
    onSettings: () => { settings.current?.showModal(); },
    onCollapse: () => { setRail("collapsed"); },
  };
  return (
    <div className="workspace" data-rail={rail} style={{ "--self-portrait": `url("${portraitFor(preferences.profile)}")` } as CSSProperties}>
      <aside className="desktop-nav" aria-label="Workspace navigation"><Sidebar {...navigation} /></aside>
      <dialog className="drawer" ref={drawer} aria-label="Workspace navigation" onClick={(event) => {
        if (event.target === event.currentTarget) drawer.current?.close();
      }}>
        <Sidebar {...navigation} drawer={drawer} />
      </dialog>
      <Settings {...preferences} dialog={settings} />
      <header className="toolbar">
        <span className="blur" aria-hidden="true" />
        <button className="open-drawer" type="button" aria-label="Open navigation" onClick={() => { drawer.current?.showModal(); }}><SymbolIcon name="sidebar" /></button>
        <button className="expand" type="button" aria-label="Expand sidebar" onClick={() => { setRail("expanded"); }}><SymbolIcon name="sidebar" /></button>
        <h1 className="sr">genui-kit</h1>
        {chat ? <span className="subtitle">Q3 review files</span> : null}
        <nav aria-label="Workspace">
          <a href="#home" aria-current={chat ? undefined : "page"}>Agent Home</a>
          <a href="#chat" aria-current={chat ? "page" : undefined}>Chat Assistant</a>
        </nav>
        <PauseControl />
        <button type="button" aria-label="About this demo" popoverTarget="about"><SymbolIcon name="info" /></button>
        <p className="sheet" id="about" popover="auto">
          {import.meta.env.MODE === "static" ? "Your text stays in this browser." : "When live, what you type goes to Google or TypeSafe, and to Anthropic."}
          {" "}People and files are samples. Confirming runs a simulation.
          <br /><br />Enter reviews or confirms, and runs at once what is private and can be undone. Esc dismisses a card. Use Ctrl or ⌘ with Enter to send to the agent.
        </p>
      </header>
      <main>
        <div className="view" hidden={chat}><AgentHome transport={transport} drawn={drawn} pick={homePick} name={preferences.profile} onContinue={(view) => { openChat(() => { chatView.current?.(view); }); }} /></div>
        <div className="view" hidden={!chat}><ChatAssistant transport={transport} drawn={drawn} pick={chatPick} open={chatView} /></div>
      </main>
    </div>
  );
}
