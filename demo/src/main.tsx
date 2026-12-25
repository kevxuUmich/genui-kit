import "./validation";
import { fetchTransport } from "@kevinxu-cmd/genui-kit/react";
import { localTransport } from "./local-route";
import { sceneTransport } from "./scenes/use-scene";
import { demoTransport } from "./transport";
import { viewTransport } from "./views/transport";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "./tokens.css";
import "./screens/composer.css";
import "./screens/feed.css";
import "./screens/limits.css";
import "./screens/record.css";
import "./page.css";
import "./workspace.css";
import "./sidebar.css";
import "./details.css";

const fixed = import.meta.env.MODE === "static";
const live = fetchTransport("/api/genui");
const transport = fixed ? sceneTransport : demoTransport(live, localTransport);
const viewer = fixed ? localTransport : viewTransport(live, localTransport);
const root = document.getElementById("root");
if (!root) throw new Error("The page has no #root to draw into.");
createRoot(root).render(
  <StrictMode>
    <App transport={transport} viewer={viewer} />
  </StrictMode>,
);
