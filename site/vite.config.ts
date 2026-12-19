import globalOptions from "./generate/content.ts";
import { viteAliases } from "../demo/aliases.ts";
import { reactRouter } from "@react-router/dev/vite";
import tailwindcss from "@tailwindcss/vite";
import { fumadocsMdx } from "fumadocs-mdx/vite";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [fumadocsMdx({ globalOptions }), tailwindcss(), reactRouter()],
  resolve: { alias: viteAliases, tsconfigPaths: true },
  server: { port: 5182, strictPort: true },
});
