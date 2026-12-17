export default {
  testRunner: "vitest",
  vitest: { configFile: "vitest.mutation.config.ts" },
  mutate: [
    "src/core/{decide,fields,json,thresholds}.ts",
    "src/core/composer/{card,keys,reduce,view}.ts",
    "src/react/{local-store,use-composer-session,use-corrections,use-decide,use-fill}.ts",
    "src/server/ops/run.ts",
  ],
  concurrency: 2,
  timeoutMS: 10_000,
  coverageAnalysis: "perTest",
  ignorePatterns: ["demo", "docs", "dist", "scripts", "coverage", "node_modules", ".git", ".github", ".env*", ".dev.vars*"],
  tempDirName: "coverage/stryker-tmp",
  reporters: ["clear-text", "progress", "html", "json"],
  htmlReporter: { fileName: "coverage/mutation/index.html" },
  jsonReporter: { fileName: "coverage/mutation/report.json" },
  thresholds: { high: 95, low: 90, break: 90 },
};
