import { remarkDropTitle } from "../../generate/remark-drop-title";
import type { Root, RootContent } from "mdast";
import { expect, test } from "vitest";
import { paragraph } from "../../generate/mdast";
import { remarkGenerated } from "../../generate/remark-generated";
import { textOf } from "./text";

const root = (...children: RootContent[]): Root => ({ type: "root", children });
const attributes = (props: Record<string, string>) => Object.entries(props).map(([name, value]) => ({ type: "mdxJsxAttribute" as const, name, value }));
const generated = (props: Record<string, string>) => ({ type: "mdxJsxFlowElement" as const, name: "Generated", children: [], attributes: attributes(props) });
const generatedInline = (props: Record<string, string>) => ({ ...generated(props), type: "mdxJsxTextElement" as const });

test("a Generated element becomes what its generator writes, and the files it read become the page's dependencies", async () => {
  const tree = root(paragraph("Before."), generated({ name: "echo", say: "hi" }), paragraph("After."));
  const added: string[] = [];
  const generators = { echo: ({ say = "" }) => Promise.resolve({ nodes: [paragraph(say)], inputs: ["/repo/input.json"] }) };
  await remarkGenerated({ generators })(tree, { path: "page.mdx", data: { _compiler: { addDependency: (file) => added.push(file) } } });
  expect(textOf(tree)).toBe("Before. hi After.");
  expect(added).toEqual(["/repo/input.json"]);
});

test("an unknown generator fails the build and names it and the page", async () => {
  await expect(remarkGenerated({ generators: {} })(root(generated({ name: "nope" })), { path: "page.mdx", data: {} })).rejects.toThrow(/nope.*page\.mdx/u);
});

test("a Generated element inside a line of text fails the build: it stands on a line of its own", async () => {
  await expect(remarkGenerated({ generators: {} })(root(paragraph("See ", generatedInline({ name: "echo" }))), { path: "page.mdx", data: {} })).rejects.toThrow(/line of its own/u);
});

test("only a leading document title is removed after metadata", () => {
  const title = { type: "heading", depth: 1, children: [] } as const;
  const tree = root({ type: "yaml", value: "" }, { type: "mdxjsEsm", value: "" }, { ...title, children: [] }, paragraph("Body"));
  remarkDropTitle()(tree);
  expect(tree.children.map(({ type }) => type)).toEqual(["yaml", "mdxjsEsm", "paragraph"]);
  const later = root(paragraph("Before"), { ...title, children: [] });
  remarkDropTitle()(later);
  expect(later.children).toHaveLength(2);
});
