import type { CorrectionStore } from "@kevinxu-cmd/genui-kit";
import { useComposer, type Attached, type Composer } from "@kevinxu-cmd/genui-kit/react";
import { useImperativeHandle, useState, useSyncExternalStore, type RefObject } from "react";
import config from "../genui.config";
import type { SceneId, SceneStep } from "../scenes/script";
import { sceneTransport, useScene } from "../scenes/use-scene";
import type { DemoTransport } from "../transport";
import type { Pickable } from "./phrases";
import { watched, type Heard, type Path } from "./watch";

const WHO = { org: "demo", user: "visitor" };
const sceneCorrections: CorrectionStore = {
  list: () => Promise.resolve([]),
  save: () => Promise.resolve(),
  remove: () => Promise.resolve(),
};

export type Handlers = Heard & { sent: (text: string, attached: Attached | null) => void };
export type PickExample = (example: Pickable) => void;
type Scene = {
  pick: RefObject<PickExample | null>;
  field: RefObject<HTMLTextAreaElement | null>;
  id: SceneId;
  steps: SceneStep[];
  opening: string;
  frame: RefObject<HTMLElement | null>;
  onEnd: () => void;
};
export type Played = {
  composer: Composer;
  path: Path;
  quiet: boolean;
  stop: () => void;
  hand: PickExample;
  onTake: ((text: string) => void) | undefined;
};

export function useScreen(base: DemoTransport, on: Handlers, corrections?: CorrectionStore): { composer: Composer; path: Path } {
  const [transport] = useState(() => watched(base, { ran: (ran) => { on.ran(ran); }, undone: (key) => { on.undone(key); } }));
  const composer = useComposer({ config, transport, who: WHO, ...(corrections && { corrections }), onSend: (text, attached) => { on.sent(text, attached); } });
  const path = useSyncExternalStore(transport.subscribe, transport.path, (): Path => "local");
  return { composer, path };
}

export function usePlayedScreen(page: DemoTransport, on: Handlers, scene: Scene): Played {
  const played = useScreen(sceneTransport, on, sceneCorrections);
  const own = useScreen(page, on);
  const [mine, setMine] = useState(false);
  const play = useScene({ ...scene, composer: played.composer });
  const shown = mine ? own : played;
  const take = (text: string) => {
    play.stop();
    setMine(true);
    own.composer.setText(text);
  };
  const hand: PickExample = ({ action, text }) => {
    const { composer } = own;
    const { card } = composer;
    if (card?.stage === "running" || card?.errorCode === "may_have_run") return;
    if (card?.stage === "open" || card?.stage === "failed") composer.dismiss();
    if (action) composer.force(action);
    take(text);
  };
  useImperativeHandle(scene.pick, () => (example: Pickable) => {
    hand(example);
    scene.field.current?.focus();
    scene.field.current?.scrollIntoView({ block: "nearest" });
  });
  return {
    composer: shown.composer,
    path: shown.path,
    quiet: !play.stopped,
    stop: play.stop,
    hand,
    onTake: mine ? undefined : take,
  };
}
