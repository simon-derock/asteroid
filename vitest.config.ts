import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["src/**/*.test.{ts,tsx}", "tests/**/*.test.ts", "tools/*.test.mjs"],
    exclude: ["tests/e2e/**"],
    // Several agents share one machine, so each run stays small.
    maxWorkers: 2,
  },
});
