import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";
import { apiOf, readApi } from "../../generate/api";

const ENTRY = fileURLToPath(new URL("../fixtures/api/entry.ts", import.meta.url));
const TSCONFIG = fileURLToPath(new URL("../../tsconfig.json", import.meta.url));

test("each export reads as its declaration: a function's signature, a type's own text, a const's type and a class's heritage", () => {
  expect(readApi(ENTRY, TSCONFIG)).toEqual([
    { name: "LIMIT", kind: "const", declaration: "const LIMIT: 3" },
    { name: "Oops", kind: "class", declaration: "class Oops extends Error" },
    { name: "Point", kind: "type", declaration: "type Point = { x: number; y?: string }" },
    { name: "plus", kind: "function", declaration: "function plus(a: number, b: number): number" },
    { name: "shout", kind: "function", declaration: "function shout(text: string, times?: number): string" },
  ]);
});

test("the server entry exports createHandler as a function", () => {
  const handler = apiOf("@kevinxu-cmd/genui-kit/server").find(({ name }) => name === "createHandler");
  expect(handler?.kind).toBe("function");
  expect(handler?.declaration).toMatch(/^function createHandler\(/u);
});
