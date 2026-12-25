import { useParams, useSearchParams } from "react-router";
import { App } from "../../../demo/src/App";
import { findEntry } from "../../../demo/library";
import { localTransport } from "../../../demo/src/local-route";
import { sceneTransport } from "../../../demo/src/scenes/use-scene";
import { Gallery } from "@/library/gallery";
import { Sample } from "@/library/sample";
import { usePreviewPage } from "@/library/use-preview-page";
import "../../../demo/src/tokens.css";
import "../../../demo/src/screens/composer.css";
import "../../../demo/src/screens/feed.css";
import "../../../demo/src/screens/limits.css";
import "../../../demo/src/screens/record.css";
import "../../../demo/src/page.css";
import "../../../demo/src/workspace.css";
import "../../../demo/src/sidebar.css";
import "../../../demo/src/details.css";
import "@/library/preview.css";

export default function Preview() {
  const { name = "overview" } = useParams();
  const [params] = useSearchParams();
  const item = name === "overview" ? null : findEntry(name);
  const ready = usePreviewPage(name, params);
  if (!ready) return null;
  if (!item) return <Gallery />;
  if (item.group === "screens") return <App transport={sceneTransport} viewer={localTransport} start={name === "chat-assistant" ? "#chat" : "#home"} />;
  const state = params.get("state") || item.states[0] || "";
  return (
    <main className="sample" data-part={name}>
      <Sample item={item} state={state} size={params.get("size") === "panel" ? "panel" : "card"} />
    </main>
  );
}
