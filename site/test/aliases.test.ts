import { expect, test } from "vitest";
import { SOURCES } from "../../demo/aliases";
import config from "../tsconfig.json";

test("samples resolve each package entry to the same source as the demo", () => {
  const entries = Object.entries(config.compilerOptions.paths).filter(([name]) => name !== "@/*");
  expect(Object.fromEntries(entries)).toEqual(Object.fromEntries(Object.entries(SOURCES).map(([name, path]) => [name, [`../${path}`]])));
});
