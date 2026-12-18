import type { BaseLayoutProps } from "fumadocs-ui/layouts/shared";
import { AREAS, PACKAGE, REPO } from "./site";

export function baseOptions(): BaseLayoutProps {
  return {
    nav: { title: PACKAGE },
    githubUrl: REPO,
    links: AREAS.map(({ title, url }) => ({ text: title, url })),
  };
}
