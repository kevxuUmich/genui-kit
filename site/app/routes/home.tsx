import { ArrowTopRightIcon, CheckIcon, CopyIcon } from "@radix-ui/react-icons";
import { useFumadocsLoader } from "fumadocs-core/source/client";
import { use, useState } from "react";
import { Link } from "react-router";
import { examples } from "@/lib/examples";
import { useMDXComponents } from "@/components/mdx";
import { Reader } from "@/components/reader";
import { DEMO_URL, NPM, PACKAGE, REPO } from "@/lib/site";
import { docs, source } from "@/lib/source";
import type { Route } from "./+types/home";

const INSTALL = `npm install ${PACKAGE}`;

export async function loader() {
  return {
    pageTree: await source.serializePageTree(source.getPageTree()),
    actions: examples,
  };
}

function Install() {
  const [status, setStatus] = useState("Copy");
  async function copy() {
    try {
      await navigator.clipboard.writeText(INSTALL);
      setStatus("Copied");
    } catch {
      setStatus("Select and copy manually");
    }
  }
  return (
    <div className="not-prose install-box">
      <code>{INSTALL}</code>
      <button type="button" aria-live="polite" onClick={() => { void copy(); }}>
        {status === "Copied" ? <CheckIcon /> : <CopyIcon />}{status}
      </button>
    </div>
  );
}

function Pathways() {
  return (
    <div className="not-prose grid grid-cols-[repeat(auto-fit,minmax(min(100%,16rem),1fr))] gap-4">
      <Link className="pathway" to="/docs">
        <div className="specimen"><code>npm install <mark>{PACKAGE}</mark></code></div>
        <div><strong>Quickstart</strong><span>Build your first card without a model key.</span></div>
      </Link>
      <a className="pathway" href="/llms.txt">
        <div className="specimen"><code>read <mark>llms.txt</mark></code></div>
        <div><strong>For agents <ArrowTopRightIcon /></strong><span>Find the Markdown index for coding agents.</span></div>
      </a>
    </div>
  );
}

function Actions({ actions }: { actions: Route.ComponentProps["loaderData"]["actions"] }) {
  const [selected, select] = useState(0);
  const action = actions[selected];
  return (
    <div className="not-prose examples">
      <div role="group" aria-label="Choose an action">
        {actions.map(({ label }, index) => (
          <button key={label} type="button" aria-pressed={selected === index} onClick={() => { select(index); }}>{label}</button>
        ))}
      </div>
      {action && <div aria-live="polite">
        <p>“{action.phrase}”</p>
        <dl className="grid grid-cols-[auto_1fr] gap-x-5 gap-y-2 text-sm">
          <dt>Tool</dt><dd><code>{action.tool}</code></dd>
          <dt>Fields</dt><dd>{action.fields.join(" · ")}</dd>
        </dl>
      </div>}
      {DEMO_URL && <a className="inline-flex items-center gap-1 p-3 underline" href={DEMO_URL}>Try the demo <ArrowTopRightIcon /></a>}
    </div>
  );
}

export default function Home({ loaderData }: Route.ComponentProps) {
  const { pageTree, actions } = useFumadocsLoader(loaderData);
  const page = docs.getPage("index.mdx");
  if (!page) throw new Error("Missing introduction");
  const { toc } = use(page.load());
  const Mdx = page.body;
  return (
    <Reader tree={pageTree} title={page.title} description={page.description} toc={toc}
      markdownUrl="/llms.mdx/index.md" githubUrl={`${REPO}/blob/main/site/content/index.mdx`}>
      <title>{PACKAGE}</title>
      <meta name="description" content={page.description} />
      <Mdx components={useMDXComponents({ Install, Pathways, Examples: () => <Actions actions={actions} /> })} />
      <footer className="mt-14 flex flex-wrap gap-5 border-t py-6 text-sm">
        <a href={REPO}>GitHub</a><a href={NPM}>npm</a><a href="/llms.txt">llms.txt</a>
        <a href={`${REPO}/blob/main/LICENSE`}>MIT</a>
      </footer>
    </Reader>
  );
}
