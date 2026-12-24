import { defineConfig, devices } from "@playwright/test";

// The built site from dist/, in the Chrome that is installed on this machine.
const PORT = 4173;
const site = process.env.ASTEROID_SITE ?? "dist";
const chrome = { channel: "chrome" };

export default defineConfig({
  testMatch: ["tests/e2e/**/*.test.ts", "src/app/browser/**/*.spec.ts"],
  outputDir: ".cache/browser",
  fullyParallel: true,
  // Several agents share one machine, so each run stays small.
  workers: 2,
  forbidOnly: Boolean(process.env.CI),
  // A flaky test is a bug, so nothing runs twice.
  retries: 0,
  reporter: "line",
  use: {
    baseURL: `http://localhost:${PORT}/asteroid/`,
    trace: "retain-on-failure",
  },
  projects: [
    { name: "phone", use: { ...devices["Pixel 7"], ...chrome } },
    {
      name: "desktop",
      use: { ...devices["Desktop Chrome"], ...chrome, viewport: { width: 1440, height: 900 } },
    },
  ],
  webServer: {
    command: `node tests/e2e/support/host.ts ${site} ${PORT}`,
    url: `http://localhost:${PORT}/asteroid/`,
    reuseExistingServer: false,
  },
});
