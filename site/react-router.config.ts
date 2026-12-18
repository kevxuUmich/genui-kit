import { copyFile } from "node:fs/promises";
import { join } from "node:path";
import type { Config } from "@react-router/dev/config";
import { fumadocsMdx } from "fumadocs-mdx/vite";
import { runnerImport } from "vite";

export default {
  ssr: false,
  async prerender() {
    const { source, docsLlms } = (
      await runnerImport<typeof import("./app/lib/source")>("./app/lib/source.ts", {
        plugins: [fumadocsMdx()],
        resolve: { tsconfigPaths: true },
      })
    ).module;
    const llms = (await docsLlms.files()).map((path) => (path === "/llms.txt" || path === "/llms-full.txt" ? path : `/llms.mdx${path}`));
    return ["/", "/api/search", ...source.getPages().map((page) => page.url), ...llms];
  },
  async buildEnd({ reactRouterConfig }) {
    const client = join(reactRouterConfig.buildDirectory, "client");
    await copyFile(join(client, "__spa-fallback.html"), join(client, "404.html"));
  },
} satisfies Config;
