import { useComposer, type Attached, type Composer } from "genui-kit/react";
import { useState, useSyncExternalStore } from "react";
import config from "../genui.config";
import type { DemoTransport } from "../transport";
import { watched, type Path, type Ran } from "./watch";

const WHO = { org: "demo", user: "visitor" };

type Handlers = { ran: (ran: Ran) => void; sent: (text: string, attached: Attached | null) => void };

export function useScreen(base: DemoTransport, on: Handlers): { composer: Composer; path: Path } {
  const [transport] = useState(() => watched(base, (ran) => { on.ran(ran); }));
  const composer = useComposer({ config, transport, who: WHO, onSend: (text, attached) => { on.sent(text, attached); } });
  const path = useSyncExternalStore(transport.subscribe, transport.path, (): Path => "local");
  return { composer, path };
}
