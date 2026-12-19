import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const CLIENT = fileURLToPath(new URL("../build/client/", import.meta.url));
export const AREAS = ["/docs", "/design-system", "/governance"];
export const builtFiles = () => readdirSync(CLIENT, { recursive: true, encoding: "utf8" });
export const builtPages = () =>
  builtFiles()
    .filter((file) => file === "index.html" || file.endsWith("/index.html"))
    .map((file) => `/${file.slice(0, -"index.html".length)}`.replace(/\/$/u, ""))
    .filter((url) => AREAS.some((area) => url === area || url.startsWith(`${area}/`)));
