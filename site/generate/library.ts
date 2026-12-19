import { existsSync, mkdirSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { findEntry, groups, library, pageUrl, statesOf, type Entry } from "../../demo/library.ts";
import { repoFile } from "./repo.ts";

function link(item: Entry) {
  return `[${item.title}](${pageUrl(item)})`;
}

function page(item: Entry) {
  const states = statesOf(item);
  const screens = item.group === "screens";
  const related = screens ? library.filter((other) => other.uses.includes(item.id) && other.group !== "foundations") : item.uses.map(findEntry);
  const lines = [
    "---", `title: ${JSON.stringify(item.title)}`, `description: ${JSON.stringify(item.purpose)}`,
    `file: demo/${item.source}`, "---", "",
  ];
  if (states.length) lines.push(`Available states include ${states.map((s) => `\`${s}\``).join(", ")}.`, "");
  if (item.group === "look-alikes") {
    lines.push("Switch between Card and Panel to compare the two layouts.", "Edits stay in this example and Reset restores the original fields.", "",
      "Each look-alike owns its controls so you can [copy the folder into your app](/docs/guides/add-a-look-alike).", "");
  }
  if (screens) lines.push("The workspace runs on sample answers in your browser.", "No message, approval or edit leaves the preview.", "");
  if (related.length) lines.push(screens ? "## Inside this screen" : "## Where it appears", "", related.map(link).join(" · "), "");
  lines.push(`<Generated name="design" id="${item.id}" />`, "", "## Checks", "",
    item.group === "look-alikes" ? "[Import boundaries](/governance/rules/layers) keep shared demo styles and components out of this folder." :
      "[Lint rules](/governance/rules/lint-rules) and [browser checks](/governance/checks/verify-a-checkout) cover changes to the workspace.", "");
  return lines.join("\n");
}

function save(path: string, content: string) {
  if (!existsSync(path) || readFileSync(path, "utf8") !== content) writeFileSync(path, content);
}

export function writeLibrary() {
  for (const group of Object.keys(groups)) {
    const folder = repoFile(`site/content/design-system/${group}`);
    mkdirSync(folder, { recursive: true });
    const items = library.filter((item) => item.group === group);
    const pages = items.map((item) => item.id);
    save(join(folder, "meta.json"), JSON.stringify({ pages }) + "\n");
    for (const item of items) save(join(folder, `${item.id}.mdx`), page(item));
    for (const path of readdirSync(folder)) {
      if (path.endsWith(".mdx") && !pages.includes(path.slice(0, -4)) && readFileSync(join(folder, path), "utf8").includes('<Generated name="design"')) {
        unlinkSync(join(folder, path));
      }
    }
  }
}
