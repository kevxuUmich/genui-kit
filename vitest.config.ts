import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    projects: [
      { test: { name: "package", include: ["test/**/*.test.ts"], environment: "node" } },
      { test: { name: "react", include: ["test/react/**/*.test.tsx"], environment: "happy-dom" } },
      { test: { name: "rules", include: ["eslint-rules/**/*.test.mjs"] } },
    ],
  },
});
