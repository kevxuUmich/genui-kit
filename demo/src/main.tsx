import "./validation";
import { fetchTransport } from "genui-kit/react";
import { localTransport } from "./local-route";
import { sceneTransport } from "./scenes/use-scene";
import { demoTransport } from "./transport";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "./tokens.css";
import "./screens/composer.css";
import "./screens/feed.css";
import "./page.css";
import "./workspace.css";
import "./sidebar.css";
import "./details.css";

const transport = import.meta.env.MODE === "static" ? sceneTransport : demoTransport(fetchTransport("/api/genui"), localTransport);
const root = document.getElementById("root");
if (!root) throw new Error("The page has no #root to draw into.");
createRoot(root).render(
  <StrictMode>
    <App transport={transport} />
  </StrictMode>,
);
