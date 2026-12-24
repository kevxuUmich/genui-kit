import { name } from "../../../package.json";

export const NAME = "genui-kit";
export const PACKAGE: string = name;
export const REPO = "https://github.com/kevxuUmich/genui-kit";
export const DEMO_URL = "https://demo.genuikit.dev";
export const NPM = `https://www.npmjs.com/package/${PACKAGE}`;
export const AREAS: readonly { title: string; url: string }[] = [
  { title: "Docs", url: "/docs" },
  { title: "Design system", url: "/design-system" },
  { title: "Governance", url: "/governance" },
];
