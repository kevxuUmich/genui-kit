import { embedSource } from "fumadocs-core/mdx-plugins/stringifier";
import { remark } from "remark";
import remarkGfm from "remark-gfm";
import type { VFile } from "vfile";
import type { Root, RootContent } from "mdast";
import { GENERATORS, type Generator } from "./generators.ts";

const markdown = remark().use(remarkGfm);

type File = { path?: string; data: { _compiler?: { addDependency(file: string): void } } };

export function remarkGenerated({ generators = GENERATORS }: { generators?: Record<string, Generator> } = {}) {
  return async (tree: Root, file: File) => {
    const path = file.path ?? "unknown page";
    async function expand(children: RootContent[]) {
      for (let index = 0; index < children.length; index++) {
        const node = children[index];
        if (!node) continue;
        if ((node.type !== "mdxJsxFlowElement" && node.type !== "mdxJsxTextElement") || node.name !== "Generated") {
          if ("children" in node) await expand(node.children);
          continue;
        }
        if (node.type === "mdxJsxTextElement") throw new Error(`<Generated /> stands on a line of its own: ${path}`);
        const attributes: Record<string, string> = {};
        for (const attr of node.attributes) {
          if (attr.type !== "mdxJsxAttribute" || typeof attr.value !== "string") throw new Error(`Use string attributes in ${path}`);
          attributes[attr.name] = attr.value;
        }
        const name = attributes.name ?? "";
        const generate = Object.hasOwn(generators, name) ? generators[name] : undefined;
        if (!generate) throw new Error(`No generator named ${name}, in ${path}`);
        const { nodes, inputs } = await generate(attributes);
        for (const input of inputs) file.data._compiler?.addDependency(input);
        let content = nodes;
        if (node.position && "value" in file) {
          const source = markdown.stringify({ type: "root", children: nodes });
          content = markdown.parse(source).children;
          embedSource(file as VFile, node, source, content);
        }
        children.splice(index, 1, ...content);
        index += content.length - 1;
      }
    }
    await expand(tree.children);
  };
}
