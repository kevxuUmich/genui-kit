import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    projects: [
      { test: { name: "package", include: ["test/core/**/*.test.ts", "test/server/**/*.test.ts", "test/react/**/*.test.ts"], environment: "node", isolate: false } },
      { test: { name: "react", include: ["test/react/**/*.test.tsx"], environment: "happy-dom", setupFiles: ["test/react/setup.ts"], isolate: false } },
    ],
  },
});
