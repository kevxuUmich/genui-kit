import { cloudflare } from "@cloudflare/vite-plugin";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { viteAliases } from "./aliases.ts";

export default defineConfig({
  resolve: { alias: viteAliases },
  plugins: [react(), cloudflare()],
});
