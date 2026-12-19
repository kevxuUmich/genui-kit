import { pageSchema } from "fumadocs-core/source/schema";
import { z } from "zod";
import { llms, loader } from "fumadocs-core/source";
import { defineDocs } from "fumadocs-mdx/macro";
import { introductionMarkdown } from "./examples";
import { PACKAGE } from "./site";

export const docs = defineDocs({
  dir: "content",
  docs: {
    async: true,
    schema: pageSchema.extend({ file: z.string().optional() }),
    postprocess: {
      includeProcessedMarkdown: true,
    },
  },
});

export const source = loader({
  source: docs.toFumadocsSource(),
  baseUrl: "/",
  pageTree: { transformers: [{ root: (root) => ({ ...root, name: PACKAGE }) }] },
});

export const docsLlms = llms(source, {
  renderPage: async (page) => {
    const markdown = await page.data.getText("processed");
    const body = page.url === "/" ? introductionMarkdown(markdown) : markdown;
    return `# ${page.data.title} (${page.url})\n\n${body}`;
  },
  renderUrl: (item) => (/^\/.*\.(md|txt)$/u.test(item.url) ? `/llms.mdx${item.url}` : item.url),
});
