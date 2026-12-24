// Mutation tests: small mistakes are put into the code, and a test has to notice each one.
//
//   npm run mutation                     pure files changed since origin/main
//   MUTATE=units npm run mutation        the same, for one folder of src/ (CI runs one job each)
//   npm run mutation -- --mutate "src/units/angle.ts"      a file of your choice
import { execFileSync } from "node:child_process";

const changes = ["diff", "--name-only", "--diff-filter=d", "origin/main...HEAD", "--", "src"];
const chosen = process.argv.indexOf("--mutate");
const files =
  chosen > 0
    ? (process.argv[chosen + 1] ?? "").split(",")
    : execFileSync("git", changes, { encoding: "utf8" })
        .split("\n")
        // Everything above app/ is pure.
        .filter((file) => file.endsWith(".ts") && !file.startsWith("src/app/"))
        .filter((file) => !/\.test\.ts$|\/testing\//.test(file))
        .filter((file) => !process.env.MUTATE || file.startsWith(`src/${process.env.MUTATE}/`));

if (files.length === 0) {
  console.log("mutation: no pure code has changed here since origin/main");
  process.exit(0);
}
const folders = [...new Set(files.map((file) => file.split("/")[1]))];

export default {
  mutate: files,
  testRunner: "vitest",
  // A folder has to be proven by its own tests, not by those of the folders built on it.
  vitest: { related: true, dir: folders.length === 1 ? `src/${folders[0]}` : "src" },
  coverageAnalysis: "perTest",
  // Several agents share one machine, so each run stays small.
  concurrency: process.env.CI ? 4 : 2,
  tempDirName: ".cache/stryker",
  // Copied for every run, but no TypeScript test reads them.
  ignorePatterns: [".venv", ".worktrees", "dist", ".cache"],
  reporters: ["clear-text"],
  clearTextReporter: { logTests: false, reportTests: false },
  // ENGINEERING.md section 6. This number only goes up.
  thresholds: { high: 95, low: 85, break: 85 },
};
