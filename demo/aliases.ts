import { fileURLToPath } from "node:url";

export const SOURCES: Record<string, string> = {
  "@kevinxu-cmd/genui-kit": "src/core/index.ts",
  "@kevinxu-cmd/genui-kit/server": "src/server/index.ts",
  "@kevinxu-cmd/genui-kit/server/testing": "src/server/testing.ts",
  "@kevinxu-cmd/genui-kit/server/typesafe": "src/server/typesafe.ts",
  "@kevinxu-cmd/genui-kit/server/gemini": "src/server/gemini.ts",
  "@kevinxu-cmd/genui-kit/server/claude": "src/server/claude.ts",
  "@kevinxu-cmd/genui-kit/react": "src/react/index.ts",
};

const REPO = new URL("../", import.meta.url);
const exactly = (specifier: string) => new RegExp(`^${specifier.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&")}$`, "u");

export const viteAliases = Object.entries(SOURCES).map(([specifier, path]) => ({
  find: exactly(specifier),
  replacement: fileURLToPath(new URL(path, REPO)),
}));
