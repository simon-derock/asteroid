// Fails when a file size is over its budget in SPEC.md section 19. Run `npm run build` first.
import { existsSync, globSync, readFileSync, statSync } from "node:fs";
import { extname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { gzipSync } from "node:zlib";

const MIB = 1024 * 1024;
export const BUDGETS = {
  "BUD-005": { what: "planet data", limit: MIB },
  "BUD-006": { what: "first load, compressed", limit: 3 * MIB },
};

// GitHub Pages sent gzip for .html, .js, .css, .json and unknown binary files, and not for .jpg
// and .pdf, when asked on 2026-12-24. Better compression is not counted on.
const ALREADY_COMPRESSED = new Set([".avif", ".gz", ".jpg", ".png", ".webp", ".woff2", ".zst"]);

/** How many bytes cross the network for a file. */
export function transferSize(name, content) {
  if (ALREADY_COMPRESSED.has(extname(name))) return content.length;
  return Math.min(content.length, gzipSync(content, { level: 6 }).length);
}

/** Every built file counts, because the service worker fetches all of them on the first visit. */
export function firstLoad(folder) {
  return globSync("**/*", { cwd: folder })
    .filter((file) => statSync(join(folder, file)).isFile())
    .map((file) => ({ file, bytes: transferSize(file, readFileSync(join(folder, file))) }))
    .sort((a, b) => b.bytes - a.bytes);
}

function main() {
  const manifest = "data/ephemeris/manifest.json";
  for (const needed of [manifest, "dist/index.html"]) {
    if (!existsSync(needed)) throw new Error(`${needed} is missing, so nothing can be measured`);
  }
  const planets = statSync(join("data/ephemeris", JSON.parse(readFileSync(manifest)).file)).size;
  const files = firstLoad("dist");
  const measured = {
    "BUD-005": planets,
    "BUD-006": files.reduce((sum, { bytes }) => sum + bytes, 0),
  };

  const kib = (bytes) => `${(bytes / 1024).toFixed(0)} KiB`;
  for (const { file, bytes } of files.slice(0, 8)) console.log(`  ${kib(bytes)}  ${file}`);
  let broken = 0;
  for (const [id, { what, limit }] of Object.entries(BUDGETS)) {
    const over = measured[id] > limit;
    if (over) broken++;
    console.log(`${id} ${what}: ${kib(measured[id])} of ${kib(limit)}${over ? "  TOO MUCH" : ""}`);
  }
  process.exit(broken ? 1 : 0);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) main();
