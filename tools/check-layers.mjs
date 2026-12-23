// Fails when a folder under src/ imports from a folder below it.
// The order is the one in ENGINEERING.md section 2.
import { globSync, readFileSync } from "node:fs";
import { dirname, join, normalize, sep } from "node:path";

const ORDER = [
  "units",
  "ephemeris",
  "panchangam",
  "chart",
  "rules",
  "solver",
  "fame",
  "present",
  "app",
];
const problems = [];

for (const file of globSync("src/**/*.{ts,tsx}")) {
  const own = ORDER.indexOf(file.split(sep)[1]);
  if (own < 0) problems.push(`${file}: folder is not in the layer order`);
  for (const [, target] of readFileSync(file, "utf8").matchAll(
    /(?:from|import)\s*\(?\s*"(\.[^"]+)"/g,
  )) {
    const other = normalize(join(dirname(file), target)).split(sep);
    if (other[0] !== "src") problems.push(`${file}: src may not import ${target}`);
    else if (ORDER.indexOf(other[1]) > own)
      problems.push(`${file}: ${ORDER[own]} may not import ${other[1]}`);
  }
}

for (const problem of problems) console.error(problem);
console.log(`layers: ${problems.length} problem(s)`);
process.exit(problems.length ? 1 : 0);
