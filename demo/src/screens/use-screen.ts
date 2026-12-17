import { useComposer, type Attached, type Composer } from "genui-kit/react";
import { useState, useSyncExternalStore, type RefObject } from "react";
import config from "../genui.config";
import type { SceneId, SceneStep } from "../scenes/script";
import { sceneTransport, useScene } from "../scenes/use-scene";
import type { DemoTransport } from "../transport";
import { watched, type Path, type Ran } from "./watch";

const WHO = { org: "demo", user: "visitor" };

export type Handlers = { ran: (ran: Ran) => void; sent: (text: string, attached: Attached | null) => void };
type Scene = { id: SceneId; steps: SceneStep[]; opening: string; frame: RefObject<HTMLElement | null>; onEnd: () => void };
export type Played = {
  composer: Composer;
  path: Path;
  quiet: boolean;
  stop: () => void;
  hand: (text: string) => void;
  onTake: ((text: string) => void) | undefined;
};

export function useScreen(base: DemoTransport, on: Handlers): { composer: Composer; path: Path } {
  const [transport] = useState(() => watched(base, (ran) => { on.ran(ran); }));
  const composer = useComposer({ config, transport, who: WHO, onSend: (text, attached) => { on.sent(text, attached); } });
  const path = useSyncExternalStore(transport.subscribe, transport.path, (): Path => "local");
  return { composer, path };
}

export function usePlayedScreen(page: DemoTransport, on: Handlers, scene: Scene): Played {
  const played = useScreen(sceneTransport, on);
  const own = useScreen(page, on);
  const [mine, setMine] = useState(false);
  const play = useScene({ ...scene, composer: played.composer });
  const shown = mine ? own : played;
  const hand = (text: string) => {
    play.stop();
    setMine(true);
    own.composer.setText(text);
  };
  const before = played.composer.text;
  return {
    composer: shown.composer,
    path: shown.path,
    quiet: !play.stopped,
    stop: play.stop,
    hand,
    onTake: mine ? undefined : (text) => { hand(text.startsWith(before) ? text.slice(before.length) : text); },
  };
}
