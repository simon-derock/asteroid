// Mutation tests: small mistakes are put into the code, and a test has to notice each one.
//
//   npm run mutation                       pure files changed since origin/main
//   npm run mutation -- --mutate "src/units/angle.ts"    a file of your choice
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";

const changed = execFileSync(
  "git",
  ["diff", "--name-only", "--diff-filter=d", "origin/main...HEAD", "--", "src"],
  { encoding: "utf8" },
)
  .split("\n")
  .filter((file) => file.endsWith(".ts") && existsSync(file))
  // Everything above app/ is pure. Tables of words have nothing to mutate but text.
  .filter((file) => !/^src\/app\/|\.test\.ts$|\/testing\//.test(file));

if (changed.length === 0 && !process.argv.includes("--mutate")) {
  console.log("mutation: no pure code has changed since origin/main");
  process.exit(0);
}

export default {
  mutate: changed,
  testRunner: "vitest",
  // Only the tests that import a mutated file run against it.
  vitest: { related: true },
  coverageAnalysis: "perTest",
  concurrency: Number(process.env.CI ? 4 : 2),
  tempDirName: ".cache/stryker",
  incremental: false,
  reporters: ["clear-text", "progress"],
  clearTextReporter: { logTests: false, reportTests: false },
  // ENGINEERING.md section 6. This number only goes up.
  thresholds: { high: 95, low: 85, break: 85 },
};
