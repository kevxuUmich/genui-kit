import { expect, test } from "vitest";
import { verifyMutations } from "./mutation-report.mjs";

const report = (...statuses) => ({
  files: { "src/react/use-decide.ts": { mutants: statuses.map((status) => ({ status, location: { start: { line: 55 } } })) } },
});

test("a runner crash fails the mutation check even when the scored changes all died", () => {
  expect(() => verifyMutations(report("Killed", "RuntimeError"))).toThrow(/use-decide.ts:55.*RuntimeError/u);
  expect(() => verifyMutations(report("Killed", "CompileError"))).toThrow(/CompileError/u);
});

test("an empty run cannot pass and Stryker remains responsible for the score", () => {
  expect(() => verifyMutations(report())).toThrow(/No mutations/u);
  expect(() => verifyMutations(report("Killed", "Timeout", "Survived", "NoCoverage"))).not.toThrow();
});
