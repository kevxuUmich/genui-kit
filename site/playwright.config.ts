import { fileURLToPath } from "node:url";
import { defineConfig, devices } from "@playwright/test";

const port = Number(process.env.GENUI_SITE_PORT ?? 4182);
const SITE = `http://127.0.0.1:${String(port)}`;

export default defineConfig({
  testDir: "e2e",
  forbidOnly: Boolean(process.env.CI),
  reporter: process.env.CI ? "github" : "list",
  use: { baseURL: SITE, trace: "retain-on-failure" },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    {
      name: "webkit",
      use: { ...devices["Desktop Safari"], trace: { mode: "retain-on-failure", screenshots: false } },
    },
  ],
  webServer: {
    command: `npm run site:build && wrangler dev --cwd site --port ${String(port)} --ip 127.0.0.1`,
    cwd: fileURLToPath(new URL("..", import.meta.url)),
    env: { WRANGLER_SEND_METRICS: "false", VITE_DEMO_URL: "" },
    url: SITE,
    timeout: 300_000,
    reuseExistingServer: false,
  },
});
