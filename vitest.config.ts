import { defineConfig } from "vitest/config";
import { viteAliases } from "./demo/aliases.ts";

export default defineConfig({
  test: {
    projects: [
      { test: { name: "package", include: ["test/**/*.test.ts"], environment: "node" } },
      { test: { name: "react", include: ["test/react/**/*.test.tsx"], environment: "happy-dom", setupFiles: ["test/react/setup.ts"] } },
      { test: { name: "rules", include: ["eslint-rules/**/*.test.mjs"] } },
      { test: { name: "demo", include: ["demo/**/*.test.ts"], environment: "node" }, resolve: { alias: viteAliases } },
    ],
  },
});
