import { Link } from "react-router";
import { Areas, SiteHeader } from "@/components/navigation";
import { PACKAGE } from "@/lib/site";

export default function NotFound() {
  return (
    <>
      <title>{`Not found · ${PACKAGE}`}</title>
      <SiteHeader />
      <main className="flex flex-1 flex-col items-center justify-center px-4 pb-14 text-center">
        <span className="text-fd-muted-foreground">404</span>
        <h1 className="my-3 text-3xl font-semibold tracking-tight">Not found</h1>
        <p className="mb-6 text-[15px] text-fd-muted-foreground">This page could not be found.</p>
        <Link className="rounded-md bg-fd-primary px-4 py-2 text-sm font-medium text-fd-primary-foreground" to="/">
          Back to the introduction
        </Link>
        <Areas className="mt-8 flex flex-wrap justify-center gap-4 md:hidden" />
      </main>
    </>
  );
}
