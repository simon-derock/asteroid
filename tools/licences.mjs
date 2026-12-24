// Fails when a package or a data file has no approved licence, or when a data file is not the
// one its manifest describes (DATA-001, DATA-002).
import { createHash } from "node:crypto";
import { existsSync, globSync, readdirSync, readFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { pathToFileURL } from "node:url";

// Packages whose code reaches the user.
const SHIPPED = ["0BSD", "Apache-2.0", "BSD-2-Clause", "BSD-3-Clause", "CC0-1.0", "ISC", "MIT"];
// Packages that only run while building or testing. Their terms ask nothing of the app.
const TOOLS = [...SHIPPED, "BlueOak-1.0.0", "CC-BY-4.0", "MPL-2.0", "PSF-2.0", "Zlib"];

// uv.lock holds no licences. These come from the metadata of each installed package, and for
// colorama, which only Windows installs, from pypi.org.
const PYTHON = {
  "ast-serialize": "MIT",
  certifi: "MPL-2.0",
  colorama: "BSD-3-Clause",
  hypothesis: "MPL-2.0",
  iniconfig: "MIT",
  jplephem: "MIT",
  librt: "MIT",
  mypy: "MIT",
  "mypy-extensions": "MIT",
  numpy: "BSD-3-Clause AND 0BSD AND MIT AND Zlib AND CC0-1.0",
  packaging: "Apache-2.0 OR BSD-2-Clause",
  pathspec: "MPL-2.0",
  pluggy: "MIT",
  pygments: "BSD-2-Clause",
  pytest: "MIT",
  ruff: "MIT",
  sgp4: "MIT",
  skyfield: "MIT",
  sortedcontainers: "Apache-2.0",
  "typing-extensions": "PSF-2.0",
};

// The licences in SPEC.md section 18, written the way a manifest writes them.
const DATA = [
  "Apache-2.0",
  "CC BY 4.0",
  "CC0 1.0",
  "CC0-1.0",
  "Free to use, no fee",
  "MIT",
  "Public domain",
  "SIL Open Font License 1.1",
];

/** Understands `A`, `A OR B` and `A AND B`, with or without outer brackets. */
export function isAllowed(licence, allowed) {
  const plain = licence.replace(/^\((.*)\)$/, "$1");
  if (/[()]/.test(plain) || (plain.includes(" OR ") && plain.includes(" AND "))) return false;
  if (plain.includes(" OR ")) return plain.split(" OR ").some((one) => allowed.includes(one));
  return plain.split(" AND ").every((one) => allowed.includes(one));
}

export function checkPackages(lock) {
  const problems = [];
  for (const [path, { license, dev, devOptional, link }] of Object.entries(lock.packages)) {
    if (path === "" || link) continue;
    const allowed = dev || devOptional ? TOOLS : SHIPPED;
    if (!license) problems.push(`${path}: no licence recorded`);
    else if (!isAllowed(license, allowed)) problems.push(`${path}: ${license} is not approved`);
  }
  return problems;
}

export function checkPython(lock) {
  const problems = [];
  for (const [, name] of lock.matchAll(/^\[\[package\]\]\nname = "([^"]+)"/gm)) {
    if (name === "asteroid-tools") continue;
    const licence = PYTHON[name];
    if (!licence) problems.push(`uv.lock: ${name} has no licence in tools/licences.mjs`);
    else if (!isAllowed(licence, TOOLS)) problems.push(`uv.lock: ${name}: ${licence}`);
  }
  return problems;
}

/** One origin and licence for the whole file, or a list called `sources`, and any part with its own. */
export function checkManifest(manifest, content) {
  const problems = [];
  for (const field of ["file", "version", "sha256"]) {
    if (!manifest[field]) problems.push(`no ${field}`);
  }
  const whole = Array.isArray(manifest.sources) ? manifest.sources : [manifest];
  const parts = Object.entries(manifest)
    .filter(([, part]) => part?.licence !== undefined)
    .map(([name, part]) => ({ name, ...part }));
  for (const source of [...whole, ...parts]) {
    const name = source.name ? `${source.name}: ` : "";
    if (!source.origin) problems.push(`${name}no origin`);
    if (!source.licence) problems.push(`${name}no licence`);
    else if (!DATA.includes(source.licence)) {
      problems.push(`${name}licence "${source.licence}" is not approved`);
    }
  }
  if (!content) problems.push(`${manifest.file} is missing`);
  else if (createHash("sha256").update(content).digest("hex") !== manifest.sha256) {
    problems.push(`${manifest.file} does not have the hash in the manifest`);
  }
  return problems;
}

/** Every file in data/ must be named somewhere in the manifest beside it. */
function checkData() {
  const problems = [];
  for (const folder of globSync("data/*")) {
    const path = join(folder, "manifest.json");
    if (!existsSync(path)) {
      problems.push(`${folder}: no manifest.json`);
      continue;
    }
    const written = JSON.parse(readFileSync(path, "utf8"));
    const manifests = Array.isArray(written) ? written : [written];
    for (const manifest of manifests) {
      const file = join(folder, String(manifest.file));
      const content = existsSync(file) ? readFileSync(file) : undefined;
      for (const problem of checkManifest(manifest, content)) problems.push(`${path}: ${problem}`);
    }
    for (const file of readdirSync(folder)) {
      if (file === "manifest.json" || JSON.stringify(written).includes(JSON.stringify(file)))
        continue;
      problems.push(`${folder}/${file}: not in the manifest`);
    }
  }
  return problems;
}

/** A font travels with its licence text. */
function checkFonts() {
  return globSync("{public,src}/**/*.{woff,woff2,ttf,otf}")
    .filter((font) => globSync(join(dirname(font), "*{OFL,LICENCE,LICENSE}*")).length === 0)
    .map((font) => `${dirname(font)}: no licence text beside ${basename(font)}`);
}

function main() {
  const problems = [
    ...checkPackages(JSON.parse(readFileSync("package-lock.json", "utf8"))),
    ...checkPython(readFileSync("uv.lock", "utf8")),
    ...checkData(),
    ...checkFonts(),
  ];
  for (const problem of problems) console.error(problem);
  console.log(`licences: ${problems.length} problem(s)`);
  process.exit(problems.length ? 1 : 0);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) main();
