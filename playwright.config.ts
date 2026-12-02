import { defineConfig, devices } from "@playwright/test";

/** Smoke tests that need NO Supabase: the app runs in demo mode. Run: `npx playwright install chromium && npm run test:e2e`. */
export default defineConfig({
  testDir: "tests/e2e",
  timeout: 30_000,
  retries: process.env.CI ? 1 : 0,
  use: { baseURL: "http://localhost:3100", trace: "retain-on-failure" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
  ],
  webServer: {
    command: "npm run dev -- --port 3100",
    url: "http://localhost:3100",
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    env: { NEXT_PUBLIC_DEMO_MODE: "true", NEXT_PUBLIC_SITE_URL: "http://localhost:3100" },
  },
});
