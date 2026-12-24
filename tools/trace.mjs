// Compares requirement IDs in SPEC.md with the IDs named in tests.
// Unknown IDs always fail. With --release, a [v1] requirement without a test fails too.
import { globSync, readFileSync } from "node:fs";

const spec = readFileSync("SPEC.md", "utf8");
const release = new Map(
  [...spec.matchAll(/^- \*\*([A-Z0-9]+-\d{3}) \[(v1|v2|later)\]/gm)].map((m) => [m[1], m[2]]),
);
for (const [, id] of spec.matchAll(/^\| \*\*(BUD-\d{3})\*\*/gm)) release.set(id, "v1");

const tests = [
  "{src,tests,rulebook}/**/*.test.{ts,tsx}",
  "src/app/browser/*.spec.ts",
  "tests/e2e/**/*.spec.ts",
  "tools/**/*.test.mjs",
  "tools/**/test_*.py",
].flatMap((pattern) => globSync(pattern));
const named = new Set();
const unknown = [];
for (const file of tests) {
  // fast-check returns a promise. Without await, a failing property still counts as passed.
  if (/(?<!await |return )\bfc\.assert\(/.test(readFileSync(file, "utf8"))) {
    unknown.push(`${file}: fc.assert needs await`);
  }
  for (const [id] of readFileSync(file, "utf8").matchAll(/\b[A-Z][A-Z0-9]+-\d{3}\b/g)) {
    if (release.has(id)) named.add(id);
    else unknown.push(`${file}: ${id} is not in SPEC.md`);
  }
}

const v1 = [...release].filter(([, when]) => when === "v1").map(([id]) => id);
const missing = v1.filter((id) => !named.has(id));
for (const line of unknown) console.error(line);
if (process.argv.includes("--release"))
  for (const id of missing) console.error(`${id} has no test`);
console.log(`trace: ${v1.length - missing.length} of ${v1.length} v1 requirements have a test`);
process.exit(unknown.length || (process.argv.includes("--release") && missing.length) ? 1 : 0);
