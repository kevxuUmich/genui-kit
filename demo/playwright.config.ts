import { fileURLToPath } from "node:url";
import { defineConfig, devices } from "@playwright/test";

const PREVIEW = "http://localhost:4181";

export default defineConfig({
  testDir: "e2e",
  forbidOnly: Boolean(process.env.CI),
  reporter: process.env.CI ? "github" : "list",
  use: { baseURL: PREVIEW, trace: "retain-on-failure" },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    {
      name: "webkit",
      use: { ...devices["Desktop Safari"], trace: { mode: "retain-on-failure", screenshots: false } },
    },
  ],
  webServer: {
    command: "npm run demo:build && npm run demo:preview",
    cwd: fileURLToPath(new URL("..", import.meta.url)),
    env: { GENUI_HARNESS: "1" },
    url: PREVIEW,
    timeout: 180_000,
    reuseExistingServer: false,
  },
});
