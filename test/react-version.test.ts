import { readFileSync } from "node:fs";
import { expect, test } from "vitest";

type Manifest = { workspaces?: string[]; dependencies?: Record<string, string>; devDependencies?: Record<string, string> };
const read = (path: string) => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url), "utf8")) as Manifest;
const pinOf = (manifest: Manifest, name: string) => manifest.dependencies?.[name] ?? manifest.devDependencies?.[name];

test("every workspace renders with the one React the root pins, 19.2.9", () => {
  const root = read("package.json");
  for (const name of ["react", "react-dom"]) {
    expect(pinOf(root, name), name).toBe("19.2.9");
    for (const workspace of root.workspaces ?? []) expect(pinOf(read(`${workspace}/package.json`), name), `${workspace} ${name}`).toBe("19.2.9");
  }
});
