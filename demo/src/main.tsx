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

const root = document.getElementById("root");
if (!root) throw new Error("The page has no #root to draw into.");
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
