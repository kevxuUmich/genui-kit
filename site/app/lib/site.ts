import { name } from "../../../package.json";

export const PACKAGE: string = name;
export const REPO = "https://github.com/kevxuUmich/genui-kit";
export const NPM = `https://www.npmjs.com/package/${PACKAGE}`;
export const AREAS: readonly { title: string; url: string }[] = [
  { title: "Docs", url: "/docs" },
  { title: "Design system", url: "/design-system" },
  { title: "Governance", url: "/governance" },
];

const demo = import.meta.env.VITE_DEMO_URL;
export const DEMO_URL = demo === "" ? undefined : demo;
