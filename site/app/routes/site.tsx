import { RootProvider } from "fumadocs-ui/provider/react-router";
import type { ReactNode } from "react";
import { isRouteErrorResponse, Outlet } from "react-router";
import SearchDialog from "@/components/search";
import "../app.css";
import type { Route } from "./+types/site";
import NotFound from "./not-found";

function Provider({ children }: { children: ReactNode }) {
  return <RootProvider search={{ SearchDialog }}>{children}</RootProvider>;
}

export default function Site() {
  return (
    <Provider>
      <Outlet />
    </Provider>
  );
}

function Problem({ error }: { error: unknown }) {
  const shown = import.meta.env.DEV && error instanceof Error ? error : undefined;
  return (
    <main className="pt-16 p-4 w-full max-w-[1400px] mx-auto">
      <h1>{isRouteErrorResponse(error) ? "Error" : "Oops!"}</h1>
      <p>{isRouteErrorResponse(error) ? error.statusText : (shown?.message ?? "An unexpected error occurred.")}</p>
      {shown?.stack !== undefined && (
        <pre className="w-full p-4 overflow-x-auto">
          <code>{shown.stack}</code>
        </pre>
      )}
    </main>
  );
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  return <Provider>{isRouteErrorResponse(error) && error.status === 404 ? <NotFound /> : <Problem error={error} />}</Provider>;
}
