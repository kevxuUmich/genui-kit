import { pageSchema } from "fumadocs-core/source/schema";
import { z } from "zod";
import { llms, loader } from "fumadocs-core/source";
import { defineDocs } from "fumadocs-mdx/macro";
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
  renderPage: async (page) => `# ${page.data.title} (${page.url})

${await page.data.getText("processed")}`,
  renderUrl: (item) => (/^\/.*\.(md|txt)$/u.test(item.url) ? `/llms.mdx${item.url}` : item.url),
});
