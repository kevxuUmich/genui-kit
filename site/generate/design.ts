import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import postcss from "postcss";
import ts from "typescript";
import type { RootContent } from "mdast";
import { findEntry, type Entry } from "../../demo/library.ts";
import { code, heading, inline, paragraph, table, text } from "./mdast.ts";
import { repoFile } from "./repo.ts";

const read = (file: string) => readFileSync(file, "utf8");
const cssFiles = (dir: string) => readdirSync(dir, { recursive: true, encoding: "utf8" }).filter((path) => path.endsWith(".css")).map((path) => join(dir, path));
const demo = (path: string) => repoFile(`demo/${path}`);

function declaration(item: Entry, path: string) {
  if (!item.symbol) return [];
  const file = ts.createSourceFile(path, read(path), ts.ScriptTarget.Latest, true);
  const fn = file.statements.find((node) => ts.isFunctionDeclaration(node) && node.name?.text === item.symbol);
  if (!fn || !ts.isFunctionDeclaration(fn)) throw new Error(`Missing ${item.symbol} in ${path}`);
  const type = fn.parameters[0]?.type?.getText();
  const alias = file.statements.find((node) => ts.isTypeAliasDeclaration(node) && node.name.text === type);
  const props = alias && ts.isTypeAliasDeclaration(alias) ? alias.type.getText() : type;
  return [code(`function ${item.symbol}(${props ? `props: ${props}` : ""})`, "tsx")];
}

const categories: Record<string, RegExp> = {
  typography: /^--(?:sans|mono)$/u,
  rounding: /^--radius-/u,
  motion: /^--ease$/u,
  elevation: /^--(?:shade|shadow-)/u,
  brand: /^--(?:venmo|robinhood|amazon|github)$/u,
};
const matches = (id: string, name: string) => categories[id]?.test(name) ?? !Object.values(categories).some((re) => re.test(name));
const references = (value: string) => Array.from(value.matchAll(/var\((--[\w-]+)/gu), (m) => m[1] ?? "");

function foundation(item: Entry) {
  const inputs = [...cssFiles(demo("src")), ...cssFiles(demo("cards"))];
  const counts = new Map<string, number>();
  const sizes = new Set<string>();
  const tokens = [];
  for (const path of inputs) {
    const root = postcss.parse(read(path), { from: path });
    root.walkDecls(({ prop, value }) => {
      for (const key of references(value)) counts.set(key, (counts.get(key) ?? 0) + 1);
      if (/^font(?:-size)?$/u.test(prop)) for (const m of value.matchAll(/[\d.]+(?:px|rem|em)\b/gu)) sizes.add(m[0]);
    });
  }
  tokens.push([text("Token"), text("Light"), text("Dark"), text("Uses")]);
  postcss.parse(read(demo(item.source))).walkDecls(/^--/u, (decl) => {
    if (!matches(item.id, decl.prop)) return;
    const pair = /^light-dark\((.+), (.+)\)$/u.exec(decl.value);
    const condition = decl.parent?.parent;
    const note = condition?.type === "atrule" ? ` ${condition.params}` : "";
    tokens.push([inline(decl.prop + note), inline(pair?.[1] ?? decl.value), inline(pair?.[2] ?? decl.value), text(String(counts.get(decl.prop) ?? 0))]);
  });
  const nodes: RootContent[] = [heading("Tokens"), paragraph("Uses count references in the workspace and action card stylesheets."), table(tokens)];
  if (item.id === "typography") nodes.push(heading("Sizes in use"), paragraph([...sizes].sort((a, b) => parseFloat(a) - parseFloat(b)).join(" · ")));
  return { inputs, nodes };
}

export function design({ id = "" }: Record<string, string>) {
  const item = findEntry(id);
  if (item.group === "foundations") return Promise.resolve(foundation(item));
  const path = demo(item.source);
  const inputs = item.group === "look-alikes" ? cssFiles(demo(`cards/${id}`)) : item.styles.map((file) => demo(`src/${file}.css`));
  const tokens = [...new Set(inputs.flatMap((file) => references(read(file))))].sort();
  const nodes: RootContent[] = [heading("Implementation"), paragraph(inline(`demo/${item.source}`)), ...declaration(item, path)];
  if (tokens.length) nodes.push(heading("Stylesheet tokens", 3), paragraph(...tokens.flatMap((name) => [inline(name), " "])));
  return Promise.resolve({ nodes, inputs: [...inputs, path] });
}
