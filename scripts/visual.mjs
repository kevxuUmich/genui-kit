import { spawnSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import process from "node:process";
import demo from "../demo/package.json" with { type: "json" };

const version = demo.devDependencies["@playwright/test"];
const image = "mcr.microsoft.com/playwright:v1.65.2-noble@sha256:d25b33f3d4d72b7cdc149823ebe8ced8df5d9cd2ceb543cfc92e1bfac071d2e5";
if (!image.includes(`:v${version}-noble@`)) throw new Error("Pin the image and digest for the demo's Playwright release before updating screenshots.");
const args = process.argv.slice(2);
const update = args.includes("--update-snapshots=all");
const baselines = "demo/visual/baselines";
const output = "demo/test-results/visual";
const root = resolve(import.meta.dirname, "..");
const mount = (path, writable = false) => ["--volume", `${resolve(root, path)}:/suite/${path}:${writable ? "rw" : "ro"}`];
const modules = ["@playwright/test", "playwright", "playwright-core"];

mkdirSync(resolve(root, output), { recursive: true });
if (update) mkdirSync(resolve(root, baselines), { recursive: true });

const result = spawnSync("docker", [
  "run", "--rm", "--init", "--network", "none", "--platform", "linux/amd64", "--shm-size", "1g",
  "--workdir", "/suite", "--env", "HOME=/tmp", "--user", `${process.getuid()}:${process.getgid()}`,
  ...modules.flatMap((name) => mount(`node_modules/${name}`)),
  ...mount("demo/package.json"), ...mount("demo/dist/client"), ...mount("demo/visual"),
  ...(update ? mount(baselines, true) : []), ...mount(output, true),
  image, "node", "node_modules/@playwright/test/cli.js", "test", "-c", "demo/visual/playwright.config.ts", ...args,
], { stdio: "inherit" });
if (result.error) throw new Error("Start Docker to compare screenshots with the pinned Linux browser.", { cause: result.error });
process.exitCode = result.status ?? 1;
