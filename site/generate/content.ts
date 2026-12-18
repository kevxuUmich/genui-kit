import { defineConfig } from "fumadocs-mdx/config";
import { remarkGenerated } from "./remark-generated.ts";

export default defineConfig({
  mdxOptions: { remarkPlugins: (defaults) => [remarkGenerated, ...defaults] },
});
