import { replaceSource } from "fumadocs-core/mdx-plugins/stringifier";
import type { Root, RootContent } from "mdast";
import type { VFile } from "vfile";

export function remarkDropTitle() {
  return function drop(tree: { children: (Root | RootContent)[] }, file?: VFile): void {
    const first = tree.children.find((node) => node.type !== "mdxjsEsm" && node.type !== "yaml");
    if (first?.type === "root") drop(first, file);
    if (first?.type !== "heading" || first.depth !== 1) return;
    if (file) replaceSource(file, first, "");
    tree.children.splice(tree.children.indexOf(first), 1);
  };
}
