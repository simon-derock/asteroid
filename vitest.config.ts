import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["src/**/*.test.ts", "tests/**/*.test.ts"],
    // Several agents share one machine, so each run stays small.
    maxWorkers: 2,
  },
});
