import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const source = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const genui = [
  { find: /^genui-kit$/, replacement: source("./src/core/index.ts") },
  { find: /^genui-kit\/server$/, replacement: source("./src/server/index.ts") },
  { find: /^genui-kit\/server\/typesafe$/, replacement: source("./src/server/typesafe.ts") },
  { find: /^genui-kit\/server\/claude$/, replacement: source("./src/server/claude.ts") },
  { find: /^genui-kit\/react$/, replacement: source("./src/react/index.ts") },
];

export default defineConfig({
  test: {
    projects: [
      { test: { name: "package", include: ["test/**/*.test.ts"], environment: "node" } },
      { test: { name: "react", include: ["test/react/**/*.test.tsx"], environment: "happy-dom", setupFiles: ["test/react/setup.ts"] } },
      { test: { name: "rules", include: ["eslint-rules/**/*.test.mjs"] } },
      { test: { name: "demo", include: ["demo/**/*.test.ts"], environment: "node" }, resolve: { alias: genui } },
    ],
  },
});
