import { index, layout, route, type RouteConfig } from "@react-router/dev/routes";

export default [
  layout("routes/site.tsx", [
    index("routes/home.tsx"),
    route("docs/*", "routes/page.tsx", { id: "docs" }),
    route("design-system/*", "routes/page.tsx", { id: "design-system" }),
    route("governance/*", "routes/page.tsx", { id: "governance" }),
    route("*", "routes/not-found.tsx"),
  ]),
  route("preview/:name", "routes/preview.tsx"),
  route("api/search", "routes/search.ts"),
  route("llms.txt", "routes/llms.txt.ts"),
  route("llms-full.txt", "routes/llms-full.txt.ts"),
  route("llms.mdx/*", "routes/llms.mdx.ts"),
] satisfies RouteConfig;
