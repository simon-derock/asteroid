import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["**/*.test.{ts,tsx,mjs}"],
    // Playwright runs the tests in tests/e2e.
    exclude: ["**/node_modules/**", "**/.*/**", "dist/**", "tests/e2e/**"],
    // Several agents share one machine, so each run stays small.
    maxWorkers: 2,
    // Some tests walk through two centuries, and mutation runs make them several times slower.
    testTimeout: 60_000,
  },
});
