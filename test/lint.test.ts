import { ESLint } from "eslint";
import { expect, test, vi } from "vitest";

vi.setConfig({ testTimeout: 30_000 });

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

test("tests share one fake of the Claude SDK", async () => {
  expect(await rules("test/server/claude.test.ts", 'import { vi } from "vitest";\nvi.mock("@anthropic-ai/sdk", () => ({ default: 1 }));\n')).toContain("no-restricted-syntax");
  expect(await rules("test/server/claude.test.ts", 'import { vi } from "vitest";\nvi.mock("@anthropic-ai/sdk", () => import("./claude-sdk"));\n')).not.toContain("no-restricted-syntax");
});

test("a test spies on the package's own files and never replaces them", async () => {
  expect(await rules("test/react/piece.test.tsx", 'import { vi } from "vitest";\nvi.mock("../../src/react/drawing/check", () => ({ pieceProblems: vi.fn() }));\n')).toContain("no-restricted-syntax");
  expect(await rules("test/react/piece.test.tsx", 'import { vi } from "vitest";\nimport * as checking from "../../src/react/drawing/check";\nvi.spyOn(checking, "pieceProblems");\n')).not.toContain("no-restricted-syntax");
});

test("server code runs on Web APIs alone", async () => {
  expect(await rules("src/server/index.ts", 'import "node:crypto";\n')).toContain("no-restricted-imports");
});

test("effects stay in hooks", async () => {
  expect(await rules("src/react/index.ts", 'import { useEffect } from "react";\nexport const e = useEffect;\n')).toContain("no-restricted-imports");
});

test("a card imports only react, genui-kit and its own folder", async () => {
  expect(await rules("demo/cards/mail/Card.tsx", 'import { x } from "../event/logic";\nexport const y = x;\n')).toContain("no-restricted-imports");
  expect(await rules("demo/cards/mail/Card.tsx", 'import { x } from "../../src/bindings";\nexport const y = x;\n')).toContain("no-restricted-imports");
  expect(await rules("demo/cards/mail/Card.tsx", 'import { createHandler } from "@kevinxu-cmd/genui-kit/server";\nexport const y = createHandler;\n')).toContain("no-restricted-imports");
  expect(await rules("demo/cards/mail/logic.test.ts", 'import { x } from "../../src/bindings";\nexport const y = x;\n')).toContain("no-restricted-imports");
  const allowed = 'import { useState } from "react";\nimport type { Candidate } from "@kevinxu-cmd/genui-kit";\nimport type { LookAlikeProps } from "@kevinxu-cmd/genui-kit/react";\nimport { describe } from "./logic";\nimport "./card.css";\nexport const all: unknown[] = [useState, describe];\nexport type T = [Candidate, LookAlikeProps];\n';
  expect(await rules("demo/cards/mail/Card.tsx", allowed)).not.toContain("no-restricted-imports");
  expect(await rules("demo/cards/mail/logic.test.ts", 'import { expect, test } from "vitest";\nimport { describe } from "./logic";\ntest("t", () => { expect(describe).toBeDefined(); });\n')).not.toContain("no-restricted-imports");
});
