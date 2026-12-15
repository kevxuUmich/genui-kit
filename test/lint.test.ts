import { ESLint } from "eslint";
import { expect, test } from "vitest";

const eslint = new ESLint();
const rules = async (filePath: string, code: string) =>
  (await eslint.lintText(code, { filePath })).flatMap((result) => result.messages.map((m) => m.ruleId));

test("a model SDK is imported only by its default binding's file", async () => {
  expect(await rules("src/server/index.ts", 'import "@anthropic-ai/sdk";\n')).toContain("@typescript-eslint/no-restricted-imports");
  expect(await rules("src/server/index.ts", 'import "@typesafe-ai/sdk";\n')).toContain("@typescript-eslint/no-restricted-imports");
  expect(await rules("src/server/claude.ts", 'import "@typesafe-ai/sdk";\n')).toContain("@typescript-eslint/no-restricted-imports");
  expect(await rules("src/server/typesafe.ts", 'import "@anthropic-ai/sdk/helpers/zod";\n')).toContain("@typescript-eslint/no-restricted-imports");
  expect(await rules("src/server/claude.ts", 'import "@anthropic-ai/sdk/helpers/zod";\n')).not.toContain("@typescript-eslint/no-restricted-imports");
});

test("server code runs on Web APIs alone", async () => {
  expect(await rules("src/server/index.ts", 'import "node:crypto";\n')).toContain("no-restricted-imports");
});

test("effects stay in hooks", async () => {
  expect(await rules("src/react/index.ts", 'import { useEffect } from "react";\nexport const e = useEffect;\n')).toContain("no-restricted-imports");
});
