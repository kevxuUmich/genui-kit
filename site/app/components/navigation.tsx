import { ArrowTopRightIcon, GitHubLogoIcon, HamburgerMenuIcon, Half2Icon, MagnifyingGlassIcon } from "@radix-ui/react-icons";
import { useSearchContext } from "fumadocs-ui/contexts/search";
import { useNotebookLayout } from "fumadocs-ui/layouts/notebook";
import { useTheme } from "next-themes";
import type { ReactNode } from "react";
import { Link, useLocation } from "react-router";
import { Mark } from "../../../demo/src/screens/Symbol";
import { AREAS, DEMO_URL, NAME, REPO } from "@/lib/site";

export function Areas({ className }: { className: string }) {
  const { pathname } = useLocation();
  const section = pathname === "/" ? "/docs" : pathname;
  return (
    <nav data-header-tabs="" aria-label="Sections" className={className}>
      {AREAS.map(({ url, title }) => (
        <Link key={url} to={url} aria-current={section === url || section.startsWith(`${url}/`) ? "location" : undefined}>{title}</Link>
      ))}
    </nav>
  );
}

export function Header() {
  const { slots } = useNotebookLayout();
  return (
    <SiteHeader>
      <slots.sidebar.trigger className="icon-button flex -ml-1.5 mr-3 md:hidden" aria-label="Navigation">
        <HamburgerMenuIcon />
      </slots.sidebar.trigger>
    </SiteHeader>
  );
}

export function SiteHeader({ children }: { children?: ReactNode }) {
  const { setOpenSearch } = useSearchContext();
  const { resolvedTheme, setTheme } = useTheme();
  return (
    <header id="nd-nav" className="sticky top-0 z-30 flex items-center border-b bg-fd-background px-4 md:px-5">
      {children}
      <Link to="/" className="brand" aria-label={`${NAME} home`}>
        <Mark />
      </Link>
      <Areas className="ml-7 hidden items-center gap-6 md:flex" />
      <div className="ml-auto flex items-center gap-1">
        <button type="button" className="search-button flex" aria-keyshortcuts="Meta+k Control+k" onClick={() => { setOpenSearch(true); }}>
          <MagnifyingGlassIcon className="md:hidden" />
          <span className="max-md:sr-only">Search</span>
          <kbd aria-hidden="true" className="hidden md:block">⌘ K</kbd>
        </button>
        <a className="icon-button flex min-w-fit gap-1 px-2" href={DEMO_URL}>Demo <ArrowTopRightIcon /></a>
        <a className="icon-button hidden md:flex" href={REPO} aria-label="GitHub"><GitHubLogoIcon /></a>
        <button type="button" className="icon-button flex" aria-label="Toggle theme" onClick={() => { setTheme(resolvedTheme === "dark" ? "light" : "dark"); }}>
          <Half2Icon />
        </button>
      </div>
    </header>
  );
}
