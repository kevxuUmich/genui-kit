import { fetchTransport } from "genui-kit/react";
import type { ReactElement } from "react";
import { localTransport } from "./local-route";
import { PauseControl } from "./scenes/PauseControl";
import { AgentHome } from "./screens/AgentHome";
import { ChatAssistant } from "./screens/ChatAssistant";
import { demoTransport } from "./transport";

const PAGE = demoTransport(fetchTransport("/api/genui"), localTransport);

export function App(): ReactElement {
  return (
    <>
      <header className="top">
        <h1>genui-kit</h1>
        <p className="lede">
          As someone types, genui-kit decides what they want done and puts the card for it in front of them, filled in and ready to confirm. Below, inside the two shapes most AI products take, everything but genui-kit is a faint wireframe.
        </p>
        <PauseControl />
      </header>
      <main>
        <ChatAssistant transport={PAGE} />
        <AgentHome transport={PAGE} />
      </main>
      <footer className="foot">
        <p>When the route is live, what you type is sent to TypeSafe and Anthropic to decide and fill the card. People, files, channels and calendars are samples, and nothing you confirm is sent anywhere.</p>
      </footer>
    </>
  );
}
