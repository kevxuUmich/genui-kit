import { statSync } from "node:fs";
import ts from "typescript";
import { SOURCES } from "../../demo/aliases.ts";
import { repoFile } from "./repo.ts";

export type ApiExport = {
  name: string;
  kind: "function" | "type" | "interface" | "class" | "const" | "enum";
  declaration: string;
};

const flags = ts.TypeFormatFlags.NoTruncation;
function describe(checker: ts.TypeChecker, exported: ts.Symbol): ApiExport {
  const name = exported.getName();
  const symbol = exported.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(exported) : exported;
  const node = symbol.declarations?.[0];
  if (!node) throw new Error(`Missing declaration for ${name}`);
  const source = node.getText().replace(/^export (?:declare )?/u, "").replace(/;$/u, "");
  if (ts.isTypeAliasDeclaration(node)) return { name, kind: "type", declaration: source };
  if (ts.isInterfaceDeclaration(node)) return { name, kind: "interface", declaration: source };
  if (ts.isEnumDeclaration(node)) return { name, kind: "enum", declaration: source };
  if (ts.isClassDeclaration(node)) {
    const bases = node.heritageClauses?.map((base) => base.getText()) ?? [];
    return { name, kind: "class", declaration: [`class ${name}`, ...bases].join(" ") };
  }
  const type = checker.getTypeOfSymbolAtLocation(symbol, node);
  if (ts.isFunctionDeclaration(node)) {
    const signatures = type.getCallSignatures().map((signature) => checker.signatureToString(signature, node, flags));
    return { name, kind: "function", declaration: signatures.map((signature) => `function ${name}${signature}`).join("\n") };
  }
  return { name, kind: "const", declaration: `const ${name}: ${checker.typeToString(type, node, flags)}` };
}

function inspect(entry: string, config: string) {
  const options = ts.getParsedCommandLineOfConfigFile(config, {}, {
    ...ts.sys, onUnRecoverableConfigFileDiagnostic: (error) => { throw new Error(ts.flattenDiagnosticMessageText(error.messageText, "\n")); },
  })?.options;
  if (!options) throw new Error(`Cannot read ${config}`);
  const program = ts.createProgram([entry], options);
  const checker = program.getTypeChecker();
  const file = program.getSourceFile(entry);
  const symbol = file && checker.getSymbolAtLocation(file);
  const items = symbol ? checker.getExportsOfModule(symbol) : [];
  if (!items.length) throw new Error(`No exports in ${entry}`);
  const entries = items.map((item) => describe(checker, item)).sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
  const sources = program.getSourceFiles().map(({ fileName }) => fileName).filter((path) => path.startsWith(repoFile("src") + "/"));
  const inputs = [config, ...sources];
  const times = inputs.map((path) => statSync(path).mtimeMs);
  return { entries, inputs, fresh: () => inputs.every((path, i) => statSync(path).mtimeMs === times[i]) };
}

const cache = new Map<string, ReturnType<typeof inspect>>();
export const readApi = (entry: string, config: string) => inspect(entry, config).entries;

export function reference(entry: string) {
  const path = SOURCES[entry];
  if (!path || !Object.hasOwn(SOURCES, entry)) throw new Error(`Unknown entry ${entry}`);
  const cached = cache.get(entry);
  if (cached?.fresh()) return cached;
  const result = inspect(repoFile(path), repoFile("tsconfig.json"));
  cache.set(entry, result);
  return result;
}

export const apiOf = (entry: string) => reference(entry).entries;
