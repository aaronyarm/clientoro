import { defineConfig, devices } from "@playwright/test";

/**
 * E2E runs against an already running app (see e2e/README.md):
 * E2E_BASE_URL (default http://localhost:3311). The app needs ALLOW_SIGNUP=true,
 * EMAIL_PROVIDER=log and a fresh database. Set PW_CHANNEL=chrome to use the
 * installed Chrome instead of downloading Playwright's browser.
 */
const channel = process.env.PW_CHANNEL || undefined;

export default defineConfig({
  testDir: "e2e",
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  timeout: 90_000,
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  use: {
    baseURL: process.env.E2E_BASE_URL || "http://localhost:3311",
    trace: "retain-on-failure",
    acceptDownloads: true,
  },
  // The local Stripe stand-in. Start the app with STRIPE_API_BASE=http://127.0.0.1:12111.
  webServer: {
    command: "node e2e/fake-stripe.mjs",
    url: "http://127.0.0.1:12111/_health",
    reuseExistingServer: !process.env.CI,
  },
  projects: [
    {
      name: "desktop",
      use: { ...devices["Desktop Chrome"], channel, viewport: { width: 1440, height: 900 } },
    },
    {
      name: "mobile",
      use: {
        ...devices["Desktop Chrome"],
        channel,
        viewport: { width: 390, height: 844 },
        hasTouch: true,
        isMobile: true,
      },
    },
  ],
});
