import { Library } from "@/components/library";
import { useFumadocsLoader } from "fumadocs-core/source/client";
import { use } from "react";
import { useMDXComponents } from "@/components/mdx";
import { Reader } from "@/components/reader";
import { PACKAGE, REPO } from "@/lib/site";
import { docs, source } from "@/lib/source";
import type { Route } from "./+types/page";

export async function loader({ url }: Route.LoaderArgs) {
  const page = source.getPage(url.pathname.split("/").filter(Boolean));
  if (!page) throw new Response("Not found", { status: 404 });
  return {
    path: page.path,
    markdownUrl: `/llms.mdx${page.url}.md`,
    pageTree: await source.serializePageTree(source.getPageTree()),
  };
}

export default function Page({ loaderData }: Route.ComponentProps) {
  const { pageTree, path, markdownUrl } = useFumadocsLoader(loaderData);
  const page = docs.getPage(path);
  if (!page) throw new Error(`unknown page: ${path}`);
  const { toc } = use(page.load());
  const Mdx = page.body;
  return (
    <Reader tree={pageTree} title={page.title} description={page.description} toc={toc}
      markdownUrl={markdownUrl} githubUrl={`${REPO}/blob/main/${encodeURI(page.file ?? `site/content/${path}`)}`}>
      <title>{`${page.title} · ${PACKAGE}`}</title>
      <meta name="description" content={page.description} />
      {path.startsWith("design-system/") && <Library key={path} path={path} />}
      <Mdx components={useMDXComponents()} />
    </Reader>
  );
}
