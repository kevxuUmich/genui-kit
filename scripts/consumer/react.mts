import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { defineConfig } from "@kevinxu-cmd/genui-kit";
import { fetchTransport, useComposer, type Composer } from "@kevinxu-cmd/genui-kit/react";

const config = defineConfig({ question: "What should happen?", none: "No action", actions: {} });

function App() {
  const composer: Composer = useComposer({
    config,
    who: { org: "work", user: "one" },
    transport: fetchTransport("https://consumer.example"),
    onSend: () => undefined,
  });
  return createElement("span", null, composer.ui.kind);
}

export function verify() {
  if (renderToStaticMarkup(createElement(App)) !== "<span>input</span>") throw new Error("SSR did not render the initial composer");
}
