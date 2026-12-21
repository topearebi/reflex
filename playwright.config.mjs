import { defineConfig, devices } from "@playwright/test";

// Browser smoke tests for the visible app. The suite serves the build-free
// static app with the repo's own dev server (node server.js) and drives it in
// headless Chromium. Run: `npm run test:browser` (after `npm install` and
// `npx playwright install chromium`). Unit tests stay in `npm test`.
const PORT = process.env.PORT || "4173";
const BASE_URL = `http://127.0.0.1:${PORT}`;

export default defineConfig({
  testDir: "./tests/browser",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: BASE_URL,
    trace: "on-first-retry",
    screenshot: "only-on-failure"
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "node server.js",
    url: `${BASE_URL}/`,
    reuseExistingServer: !process.env.CI,
    timeout: 30000,
    env: { PORT }
  }
});
