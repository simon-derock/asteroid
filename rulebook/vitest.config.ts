import { defineConfig } from "vitest/config";

// Until the main configuration includes this folder, run:
// npx vitest run --config rulebook/vitest.config.ts
export default defineConfig({
  test: { root: new URL("..", import.meta.url).pathname, include: ["rulebook/**/*.test.ts"] },
});
