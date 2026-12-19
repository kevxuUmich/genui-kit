import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { configDefaults, defineConfig } from "vitest/config";
import { viteAliases } from "./demo/aliases.ts";

const OFFLINE = `export default { fetch: () => new Response("A test never reaches the network.", { status: 599 }) };`;

export default defineConfig({
  test: {
    projects: [
      { test: { name: "package", include: ["test/**/*.test.ts"], environment: "node" } },
      { test: { name: "react", include: ["test/react/**/*.test.tsx"], environment: "happy-dom", setupFiles: ["test/react/setup.ts"] } },
      { test: { name: "rules", include: ["eslint-rules/**/*.test.mjs", "scripts/**/*.test.mjs"] } },
      { test: { name: "site-examples", include: ["site/test/**/*.test.tsx"], environment: "happy-dom", setupFiles: ["test/react/setup.ts"] }, resolve: { alias: viteAliases } },
      { test: { name: "site", include: ["site/test/**/*.test.ts"], environment: "node" } },
      {
        test: { name: "demo", include: ["demo/**/*.test.ts"], exclude: [...configDefaults.exclude, "demo/worker/**"], environment: "node" },
        resolve: { alias: viteAliases },
      },
      {
        plugins: [
          cloudflareTest({
            wrangler: { configPath: "./demo/wrangler.jsonc" },
            miniflare: {
              outboundService: "offline",
              workers: [{ name: "offline", modules: true, script: OFFLINE }],
            },
          }),
        ],
        test: { name: "worker", include: ["demo/worker/**/*.test.ts"], testTimeout: 30_000 },
        resolve: { alias: viteAliases },
      },
    ],
  },
});
