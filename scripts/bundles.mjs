import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { build } from "esbuild";
import pkg from "../package.json" with { type: "json" };
import { totalGzip } from "./limits.mjs";

const root = join(import.meta.dirname, "..");
const limits = {
  ".": 16_400,
  "./react": 36_800,
  "./kit.css": 2_300,
  "./server": 44_700,
  "./server/testing": 44_700,
  "./server/claude": 103_000,
  "./server/typesafe": 750,
  "./server/gemini": 1_050,
};

async function bundled(entry) {
  const { outputFiles } = await build({
    absWorkingDir: root,
    entryPoints: [entry],
    outdir: "out",
    write: false,
    bundle: true,
    minify: true,
    format: "esm",
    platform: "browser",
    target: "es2022",
    external: Object.keys(pkg.peerDependencies),
  });
  return outputFiles.map((file) => file.contents);
}

function assets(folder, pattern) {
  const dir = join(root, "demo/dist", folder);
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && pattern.test(entry.name))
    .map((entry) => readFileSync(join(entry.parentPath, entry.name)));
}

export async function bundles() {
  if (existsSync(join(root, "demo/dist/client/harness.html"))) throw new Error("Build the production demo without GENUI_HARNESS before measuring.");
  const worker = JSON.parse(readFileSync(join(root, "demo/wrangler.jsonc"), "utf8"));
  const size = (name, chunks, limit) => ({ name, actual: totalGzip(chunks), limit, unit: "gzip bytes" });
  const entries = await Promise.all(Object.entries(pkg.exports).map(async ([name, entry]) => {
    const label = name === "." ? pkg.name : pkg.name + name.slice(1);
    return size(label, await bundled(entry.import?.default ?? entry), limits[name]);
  }));
  return [
    ...entries,
    size("Demo JavaScript", assets("client", /\.m?js$/u), 199_100),
    size("Demo CSS", assets("client", /\.css$/u), 21_600),
    size("Worker JavaScript", assets(worker.name.replaceAll("-", "_"), /\.m?js$/u), 390_000),
  ];
}
