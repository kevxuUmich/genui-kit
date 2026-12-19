import type { Root } from "fumadocs-core/page-tree";
import type { TOCItemType } from "fumadocs-core/toc";
import { useTreeContext } from "fumadocs-ui/contexts/tree";
import { DocsLayout } from "fumadocs-ui/layouts/notebook";
import { DocsBody, DocsPage, DocsTitle, MarkdownCopyButton, ViewOptionsPopover } from "fumadocs-ui/layouts/notebook/page";
import type { ReactNode } from "react";
import { useLocation } from "react-router";
import { Areas, Header } from "./navigation";

function Category() {
  const { pathname } = useLocation();
  const { root } = useTreeContext();
  let name = root.name;
  for (const item of root.children) {
    if (item.type === "separator") name = item.name;
    if (item.type === "page" && item.url === pathname) break;
  }
  return <div className="category">{name}</div>;
}

type ReaderProps = {
  tree: Root;
  title: string;
  description: string | undefined;
  markdownUrl: string;
  githubUrl: string;
  toc: TOCItemType[];
  children: ReactNode;
};

function withIntroduction(tree: Root) {
  const intro = tree.children.find((node) => node.type === "page" && node.url === "/");
  if (!intro) throw new Error("Add the introduction to the site navigation");
  const children = tree.children.filter((node) => node !== intro).map((node) => {
    if (node.type !== "folder" || !node.children.some((item) => item.type === "page" && item.url === "/docs")) return node;
    const items = [...node.children];
    items.splice(1, 0, { ...intro, name: "Introduction" });
    return { ...node, children: items };
  });
  return { ...tree, children };
}

export function Reader({ tree, title, description, markdownUrl, githubUrl, toc, children }: ReaderProps) {
  const { pathname } = useLocation();
  const overview = { title: "Overview", url: "#overview", depth: 2 };
  const headings = toc.some((item) => item.url === overview.url) ? toc : [overview, ...toc];
  return (
    <DocsLayout tree={withIntroduction(tree)} nav={{ mode: "top" }} tabs={false} slots={{ header: Header }}
      sidebar={{ collapsible: false, banner: <Areas className="flex flex-wrap gap-4 md:hidden" /> }}>
      <DocsPage toc={headings} tableOfContent={{ single: true, list: { thumbBox: false } }}
        breadcrumb={{ enabled: false }} footer={{ enabled: pathname !== "/" }}>
        <div className="page-heading" id={headings[0] === overview ? "overview" : undefined}>
          <Category />
          <DocsTitle>{title}</DocsTitle>
          <div className="page-actions">
            <MarkdownCopyButton markdownUrl={markdownUrl}>Copy page</MarkdownCopyButton>
            <ViewOptionsPopover markdownUrl={markdownUrl} githubUrl={githubUrl} aria-label="Page options"><span className="sr-only">Open</span></ViewOptionsPopover>
          </div>
          {description && <p>{description}</p>}
        </div>
        <DocsBody>{children}</DocsBody>
      </DocsPage>
    </DocsLayout>
  );
}
