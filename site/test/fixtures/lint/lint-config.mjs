const local = { rules: { "no-x": { meta: { messages: { x: "Say it in a name." } }, create: () => ({}) } } };

export default [
  { ignores: ["dist/"] },
  { name: "preset/recommended", rules: { "no-debugger": "error", "max-len": ["error", { code: 80 }] } },
  { plugins: { local }, rules: { "local/no-x": "error" } },
  { files: ["src/core/**"], ignores: ["**/*.test.*"], rules: { "no-restricted-imports": ["error", { patterns: [{ regex: "^node:", message: "Core runs anywhere." }] }] } },
  { files: [["src/**", "**/*.tsx"]], rules: { "max-lines": ["error", { max: 300 }] } },
  { files: ["src/**"], rules: { "no-console": "error", "no-eval": "off" } },
];
