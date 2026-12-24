import { defineConfig, devices } from "@playwright/test";

// The built sites, in the Chrome that is installed on this machine. The interface's own tests
// need known answers, so they run on a build with the fake engine. All others use the real one.
const REAL = { folder: process.env.ASTEROID_SITE ?? "dist", port: 4173 };
const FAKE = { folder: ".cache/fake-site", port: 4174 };

const address = (port: number) => `http://localhost:${port}/asteroid/`;
const phone = { ...devices["Pixel 7"], channel: "chrome" };
const desktop = {
  ...devices["Desktop Chrome"],
  channel: "chrome",
  viewport: { width: 1440, height: 900 },
};
const real = { testMatch: "tests/e2e/**/*.test.ts" };
const fake = { testMatch: "src/app/browser/**/*.spec.ts" };

export default defineConfig({
  outputDir: ".cache/browser",
  fullyParallel: true,
  // Several agents share one machine, so each run stays small.
  workers: 2,
  forbidOnly: Boolean(process.env.CI),
  // A flaky test is a bug, so nothing runs twice.
  retries: 0,
  reporter: "line",
  use: { trace: "retain-on-failure" },
  projects: [
    { name: "phone", ...real, use: { ...phone, baseURL: address(REAL.port) } },
    { name: "desktop", ...real, use: { ...desktop, baseURL: address(REAL.port) } },
    { name: "phone-fake", ...fake, use: { ...phone, baseURL: address(FAKE.port) } },
    { name: "desktop-fake", ...fake, use: { ...desktop, baseURL: address(FAKE.port) } },
  ],
  webServer: [REAL, FAKE].map(({ folder, port }) => ({
    command: `node tests/e2e/support/host.ts ${folder} ${port}`,
    url: address(port),
    reuseExistingServer: false,
  })),
});
