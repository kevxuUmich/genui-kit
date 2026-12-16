import { fileURLToPath } from "node:url";
import { cloudflare } from "@cloudflare/vite-plugin";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { viteAliases } from "./aliases.ts";

const page = (name: string) => fileURLToPath(new URL(name, import.meta.url));
const pages = process.env.GENUI_HARNESS === "1" ? { index: page("index.html"), harness: page("harness.html") } : { index: page("index.html") };

export default defineConfig({
  resolve: { alias: viteAliases },
  plugins: [react(), cloudflare()],
  environments: { client: { build: { rolldownOptions: { input: pages } } } },
});
