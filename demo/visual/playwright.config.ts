import { defineConfig } from "@playwright/test";
import { profiles } from "./cases";

export default defineConfig({
  testDir: ".",
  outputDir: "../test-results/visual/results",
  snapshotPathTemplate: "{testDir}/baselines/{projectName}/{arg}{ext}",
  updateSnapshots: "none",
  forbidOnly: true,
  fullyParallel: true,
  workers: 2,
  reporter: "line",
  expect: {
    timeout: 10_000,
    toHaveScreenshot: { animations: "disabled", caret: "hide", maxDiffPixels: 0, threshold: 0.1 },
  },
  use: {
    browserName: "chromium",
    baseURL: "http://localhost",
    deviceScaleFactor: 1,
    locale: "en-US",
    timezoneId: "America/New_York",
    reducedMotion: "reduce",
    launchOptions: { args: ["--disable-skia-runtime-opts"] },
  },
  projects: [...profiles],
});
