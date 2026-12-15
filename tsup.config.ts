import { defineConfig } from "tsup";

export default defineConfig({
  entry: {
    index: "src/core/index.ts",
    server: "src/server/index.ts",
    react: "src/react/index.ts",
    cli: "src/cli/index.ts",
  },
  format: ["esm", "cjs"],
  dts: true,
  clean: true,
  external: ["react", "@typesafe-ai/sdk", "@anthropic-ai/sdk"],
});
