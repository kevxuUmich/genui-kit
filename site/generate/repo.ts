import { basename, resolve } from "node:path";

export const REPO_ROOT = basename(process.cwd()) === "site" ? resolve("..") : process.cwd();
export const repoFile = (path: string) => resolve(REPO_ROOT, path);
