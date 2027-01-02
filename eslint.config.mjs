import eslint from "@eslint/js";
import { defineConfig } from "eslint/config";
import tseslint from "typescript-eslint";
import reactHooks from "eslint-plugin-react-hooks";
import comments from "@eslint-community/eslint-plugin-eslint-comments/configs";
import noComments from "./eslint-rules/no-comments.mjs";

const SDKS = {
  typesafe: {
    regex: "^@typesafe-ai/sdk(/|$)",
    message: "Only src/server/typesafe.ts imports @typesafe-ai/sdk. Every decision goes through the classify binding.",
  },
  claude: {
    regex: "^@anthropic-ai/sdk(/|$)",
    message: "Only src/server/claude.ts imports @anthropic-ai/sdk. Every fill goes through the write binding, every view through the generate binding, every card's look through the style binding, and every drawn piece through the draw binding.",
  },
};
const HOOKS = ["src/react/use-*.ts", "src/react/use-*.tsx"];
const DEMO_HOOKS = ["demo/**/use-*.ts", "demo/**/use-*.tsx"];
const SITE_HOOKS = ["site/**/use-*.ts", "site/**/use-*.tsx"];
const TESTS = ["test/**", "**/*.test.*", "**/*.spec.*"];

const LAYERS = {
  core: [
    {
      regex: "(^|/)(server|react|react-dom|cli)(/|$)|^node:",
      message: "src/core is the bottom layer and runs anywhere: no React, no Node built-ins, nothing from server, react or cli. Take what it needs as an argument.",
    },
  ],
  react: [
    {
      regex: "(^|/)(server|cli)(/|$)|^node:",
      message: "src/react runs in the browser and builds on src/core alone: no server code, no CLI, no Node built-ins.",
    },
  ],
  server: [
    {
      regex: "(^|/)(react|react-dom|cli)(/|$)",
      message: "src/server returns data and builds on src/core alone. Let src/react draw it.",
    },
    { regex: "^node:", message: "src/server runs on Node, Workers and in the browser: use Web APIs." },
  ],
  cli: [
    {
      regex: "(^|/)(react|react-dom)(/|$)",
      message: "src/cli prints. It builds on src/core and src/server, never React.",
    },
  ],
};

const effects = (where) => ({
  name: "react",
  importNames: ["useEffect", "useLayoutEffect"],
  message: `Effects live in a ${where} hook. Derive the value during render, reset state with a key, or act in the event handler.`,
});

const CARD = {
  regex: "^(?!(react|react-dom|react-dom/client|@kevinxu-cmd/genui-kit|@kevinxu-cmd/genui-kit/react|vitest)$)(?!\\./(?:(?!\\.\\./).)*$).*",
  message: "A card imports only react, @kevinxu-cmd/genui-kit and its own files, so it copies into an app whole.",
};

const restrictImports = (name, paths = []) => ["error", { paths, patterns: LAYERS[name] }];
const restrictSdks = (...names) => ["error", { patterns: names.map((name) => SDKS[name]) }];

const TIMERS = ["setTimeout", "setInterval", "requestAnimationFrame", "requestIdleCallback", "queueMicrotask"];
const timers = (message) => ({
  "no-restricted-globals": ["error", ...TIMERS.map((name) => ({ name, message }))],
  "no-restricted-properties": [
    "error",
    ...["window", "globalThis"].flatMap((object) => TIMERS.map((property) => ({ object, property, message }))),
  ],
});

export default defineConfig(
  {
    ignores: ["dist/", "coverage/", "node_modules/", "demo/dist/", "demo/.wrangler/", "demo/test-results/", "demo/playwright-report/", "demo/worker-configuration.d.ts", "site/build/", "site/.react-router/", "site/.wrangler/", "site/test-results/", "site/playwright-report/"],
  },
  { linterOptions: { reportUnusedDisableDirectives: "error" } },
  eslint.configs.recommended,
  comments.recommended,
  {
    plugins: { genui: { rules: { "no-comments": noComments } } },
    rules: {
      "genui/no-comments": "error",
      "@eslint-community/eslint-comments/require-description": ["error", { ignore: ["eslint-enable"] }],
      "@eslint-community/eslint-comments/disable-enable-pair": ["error", { allowWholeFile: true }],
    },
  },
  {
    files: ["**/*.ts", "**/*.tsx"],
    extends: [tseslint.configs.strictTypeChecked, { name: "react-hooks/recommended-latest", plugins: { "react-hooks": reactHooks }, rules: reactHooks.configs["recommended-latest"].rules }],
    languageOptions: { parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname } },
    rules: {
      "@typescript-eslint/only-throw-error": ["error", { allow: [{ from: "lib", name: "Response" }] }],
    },
  },
  { files: TESTS, rules: { "@typescript-eslint/require-await": "off" } },
  {
    files: ["test/**"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: "CallExpression[callee.object.name='vi'][callee.property.name='mock'][arguments.0.value='@anthropic-ai/sdk']:not([arguments.1.body.type='ImportExpression'])",
          message: 'Fake the Claude SDK with vi.mock("@anthropic-ai/sdk", () => import("./claude-sdk")). The mutation run shares modules between test files, so a second fake breaks the first.',
        },
        {
          selector: "CallExpression[callee.object.name='vi'][callee.property.name='mock'][arguments.0.value=/^\\./]",
          message: "Import the file as a namespace and replace what you need with vi.spyOn. The mutation run shares modules between test files, so a file may already be loaded and vi.mock is ignored.",
        },
      ],
    },
  },
  {
    files: ["site/e2e/**", "demo/e2e/**"],
    rules: {
      "no-restricted-syntax": [
        "error",
        { selector: "Literal[value='networkidle']", message: "WebKit sometimes never reports networkidle, so the test hangs. Open the page with openPage from site/e2e/open-page.ts, or wait for what the test needs to see." },
      ],
    },
  },
  {
    files: ["src/**"],
    ignores: TESTS,
    rules: {
      "max-lines": ["error", { max: 300, skipBlankLines: true }],
      "max-lines-per-function": ["error", { max: 60, skipBlankLines: true }],
      "@typescript-eslint/no-restricted-imports": restrictSdks("typesafe", "claude"),
    },
  },
  { files: ["src/server/typesafe.ts"], rules: { "@typescript-eslint/no-restricted-imports": restrictSdks("claude") } },
  { files: ["src/server/claude.ts"], rules: { "@typescript-eslint/no-restricted-imports": restrictSdks("typesafe") } },
  {
    files: ["src/core/**"],
    ignores: TESTS,
    rules: {
      "no-restricted-imports": restrictImports("core"),
      ...timers("src/core is pure. Take time as an argument and let src/react or src/server keep the clock."),
    },
  },
  { files: ["src/server/**"], ignores: TESTS, rules: { "no-restricted-imports": restrictImports("server") } },
  { files: ["src/cli/**"], ignores: TESTS, rules: { "no-restricted-imports": restrictImports("cli") } },
  {
    files: ["src/react/**"],
    ignores: [...TESTS, ...HOOKS],
    rules: {
      "no-restricted-imports": restrictImports("react", [effects("src/react/use-*.ts")]),
      ...timers("Timers don't sequence renders. Act in the event handler, use a ref callback, or move the timer into a src/react/use-*.ts hook."),
    },
  },
  { files: HOOKS, ignores: TESTS, rules: { "no-restricted-imports": restrictImports("react") } },
  { files: ["demo/**/*.ts", "demo/**/*.tsx", "site/**/*.ts", "site/**/*.tsx"], rules: { "@typescript-eslint/no-restricted-imports": restrictSdks("typesafe", "claude") } },
  {
    files: ["demo/**", "site/**"],
    ignores: [...TESTS, ...DEMO_HOOKS, ...SITE_HOOKS],
    rules: {
      "no-restricted-imports": ["error", { paths: [effects("use-*.ts")] }],
      ...timers("Timers don't sequence renders. Act in the event handler, or move the timer into a use-*.ts hook."),
    },
  },
  { files: ["demo/cards/**"], rules: { "no-restricted-imports": ["error", { patterns: [CARD] }] } },
  {
    files: ["demo/cards/**"],
    ignores: [...TESTS, ...DEMO_HOOKS],
    rules: { "no-restricted-imports": ["error", { paths: [effects("use-*.ts")], patterns: [CARD] }] },
  },
  {
    files: ["src/react/**/*.tsx"],
    ignores: [...TESTS, "src/react/kit/**"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: "JSXAttribute[name.name='style'], JSXAttribute[name.name='className'][value.type='Literal']",
          message: "The package ships unstyled parts, and only src/react/kit carries a look, in the optional kit.css. Take className from the app's props and pass it through.",
        },
      ],
    },
  },
);
