import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import process from "node:process";
import pkg from "../package.json" with { type: "json" };
import { assess } from "./limits.mjs";

const root = join(import.meta.dirname, "..");
const env = { ...process.env, NODE_PATH: "", TYPESAFE_API_KEY: "", GEMINI_API_KEY: "", ANTHROPIC_API_KEY: "" };
const files = join(import.meta.dirname, "consumer");
const consumers = {
  base: [],
  react: ["react", "react-dom", "@types/react", "@types/react-dom"],
  claude: ["@anthropic-ai/sdk"],
  typesafe: ["@typesafe-ai/sdk"],
  gemini: [],
};
const peers = Object.keys(pkg.peerDependencies);
const archiveLimit = 211_000;

function run(cwd, program, args, expected = 0) {
  const result = spawnSync(program, args, { cwd, env, encoding: "utf8" });
  if (result.error) throw result.error;
  assert.equal(result.status, expected, [program, ...args, result.stdout, result.stderr].join("\n"));
  return result.stdout;
}

function npm(cwd, args) {
  const cli = process.env.npm_execpath;
  return cli ? run(cwd, process.execPath, [cli, ...args]) : run(cwd, "npm", args);
}

function pack(dir) {
  const output = npm(root, ["pack", "--ignore-scripts", "--json", "--pack-destination", dir]);
  const [archive] = JSON.parse(output);
  const errors = assess([{ name: "npm tarball", actual: archive.size, unit: "bytes", limit: archiveLimit }]);
  assert.equal(errors.length, 0, errors.join("\n"));
  process.stdout.write(`npm tarball ${archive.size} bytes (limit ${archiveLimit})\n`);
  const paths = new Set(archive.files.map((file) => file.path));
  const entries = Object.values(pkg.exports).flatMap((entry) => (typeof entry === "string" ? [entry] : [entry.import.default, entry.import.types, entry.require.default, entry.require.types]));
  for (const path of [...entries, ...Object.values(pkg.bin), ...pkg.files.filter((path) => path.endsWith(".md"))]) {
    assert(paths.has(path.replace(/^\.\//u, "")), `Missing ${path} in ${archive.filename}`);
  }
  return join(dir, archive.filename);
}

function install(dir, packages) {
  npm(dir, ["install", "--ignore-scripts", "--no-audit", "--no-fund", "--prefer-offline", ...packages]);
}

function consumer(dir, name, missing = []) {
  const source = join(files, `${name}.mts`);
  const inputs = [`${name}.mts`, `${name}.cts`];
  for (const input of inputs) copyFileSync(source, join(dir, input));
  run(dir, process.execPath, [
    join(root, "node_modules/typescript/bin/tsc"), "--ignoreConfig", "--target", "es2023", "--module", "nodenext",
    "--strict", "--exactOptionalPropertyTypes", "--noUncheckedIndexedAccess", "--skipLibCheck", "false", ...inputs,
  ]);
  run(dir, process.execPath, ["run.mjs", name, ...missing]);
  process.stdout.write(`${name} passed in ESM and CommonJS with strict declarations\n`);
}

function cli(dir) {
  const bin = join(dir, "node_modules/.bin/genui");
  copyFileSync(join(files, "base.mts"), join(dir, "genui.config.ts"));
  const evaluate = (expect, code, ...args) => {
    writeFileSync(join(dir, "genui.eval.json"), JSON.stringify([{ text: "save a note about lunch", expect }]));
    return run(dir, bin, ["eval", ...args], code);
  };
  assert.match(evaluate("save", 0), /1 case passes offline/u);
  assert.match(evaluate("none", 1), /expected none/u);
  assert.match(evaluate("save", 2, "--online"), /TYPESAFE_API_KEY/u);
  assert.match(evaluate("save", 2, "--online", "--provider", "gemini"), /GEMINI_API_KEY/u);
  writeFileSync(join(dir, "genui.fill.json"), "[]");
  assert.match(evaluate("save", 2, "--fill", "genui.fill.json"), /not in the expected shape/u);
  process.stdout.write("Installed genui CLI returned 0, 1 and 2 as expected\n");
}

function check(folder) {
  const archive = pack(folder);
  for (const [name, extras] of Object.entries(consumers)) {
    const dir = join(folder, name);
    mkdirSync(dir);
    writeFileSync(join(dir, "package.json"), JSON.stringify({ name: "consumer", private: true }));
    copyFileSync(join(files, "run.mjs"), join(dir, "run.mjs"));
    install(dir, [archive, ...extras.map((dependency) => `${dependency}@${pkg.devDependencies[dependency]}`)]);
    consumer(dir, name, peers.filter((peer) => !extras.includes(peer)));
    if (name === "base") cli(dir);
  }
}

const dir = mkdtempSync(join(tmpdir(), "genui-consumer-"));
try {
  check(dir);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
