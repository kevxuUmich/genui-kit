import { copyFile } from "node:fs/promises";
import { defineConfig } from "tsup";

export default defineConfig({
  entry: {
    index: "src/core/index.ts",
    server: "src/server/index.ts",
    "server/testing": "src/server/testing.ts",
    "server/typesafe": "src/server/typesafe.ts",
    "server/gemini": "src/server/gemini.ts",
    "server/claude": "src/server/claude.ts",
    react: "src/react/index.ts",
    cli: "src/cli/index.ts",
  },
  format: ["esm", "cjs"],
  splitting: true,
  dts: true,
  clean: true,
  external: ["react", "@typesafe-ai/sdk", "@anthropic-ai/sdk"],
  onSuccess: () => copyFile("src/react/kit/kit.css", "dist/kit.css"),
});
