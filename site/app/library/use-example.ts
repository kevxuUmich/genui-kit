import { useEffect, useRef } from "react";
import type { Composer } from "@kevinxu-cmd/genui-kit/react";
import { EXAMPLES, TENTATIVE_TEXT } from "../../../demo/src/screens/phrases";
import { sceneTransport } from "../../../demo/src/scenes/use-scene";
import type { DemoTransport } from "../../../demo/src/transport";
import { choice } from "../../../demo/visual/cases";

export const sampleTransport: DemoTransport = {
  ...sceneTransport,
  decide: (text, options) => text === choice.text
    ? Promise.resolve({ action: "send_email", probabilities: choice.probabilities, source: "model", model: "sample" })
    : sceneTransport.decide(text, options),
};

export function useExample(composer: Composer, state: string) {
  const prepared = useRef(false);
  const opened = useRef(false);
  useEffect(() => {
    if (prepared.current) return;
    const frame = requestAnimationFrame(() => {
      prepared.current = true;
      if (state === "ghost") composer.setText(TENTATIVE_TEXT);
      if (state === "choose") composer.setText(choice.text);
      if (state === "committed" || state === "open") composer.setText(EXAMPLES[0].text);
    });
    return () => { cancelAnimationFrame(frame); };
  }, [composer, state]);
  useEffect(() => {
    if (state === "open" && composer.card?.stage === "shown" && !opened.current) {
      opened.current = true;
      composer.review();
    }
  }, [composer, state]);
}
