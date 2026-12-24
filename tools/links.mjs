// Fails when a document has a broken link or an example that no longer runs.
//
//   node tools/links.mjs          links inside the repository, and all examples
//   node tools/links.mjs --web    links to other sites as well
//
// Examples: npm scripts and files named in a `sh` block must exist, `json` must parse, `ts` must
// be valid TypeScript, and a block marked `ts run` is run from the root of the repository.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { dirname, join, normalize } from "node:path";
import { pathToFileURL } from "node:url";

const FENCE = /^( *)(`{3,}|~{3,})([^\n]*)\n([\s\S]*?)^ *\2 *$/gm;

/** The part of a document outside code blocks and inline code, with its line numbers kept. */
const prose = (text) =>
  text.replace(FENCE, (block) => block.replace(/[^\n]/g, "")).replace(/`[^`\n]*`/g, "");

/** The addresses that GitHub gives to the headings of a document. */
export function headingAnchors(text) {
  const seen = new Map();
  const headings = text.replace(FENCE, "").matchAll(/^#{1,6} +(.+?) *#*$/gm);
  return [...headings].map(([, heading]) => {
    const words = heading.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").toLowerCase();
    const anchor = words.replace(/[^\p{L}\p{M}\p{N}\p{Pc}\- ]/gu, "").replaceAll(" ", "-");
    const before = seen.get(anchor) ?? 0;
    seen.set(anchor, before + 1);
    return before ? `${anchor}-${before}` : anchor;
  });
}

/** Every link target in a document, as `{ line, target }`. */
export function linksIn(text) {
  const links = [];
  prose(text)
    .split("\n")
    .forEach((content, at) => {
      const found = [
        ...content.matchAll(/\]\(<?([^)\s>]+)>?(?:\s+"[^"]*")?\)/g),
        ...content.matchAll(/^ *\[[^\]]+\]: *<?([^\s>]+)>?/g),
        ...content.matchAll(/<(https?:\/\/[^>\s]+)>/g),
        ...content.matchAll(/\b(?:href|src)="([^"]+)"/g),
      ];
      for (const [, target] of found) links.push({ line: at + 1, target });
    });
  return links;
}

const isOutside = (target) => /^[a-z][a-z0-9+.-]*:/i.test(target);

/** `read` returns the text of a path, "" for a folder or a binary file, undefined if missing. */
export function brokenLinks(path, text, read) {
  const problems = [];
  for (const { line, target } of linksIn(text)) {
    if (isOutside(target)) continue;
    const [file, anchor] = decodeURIComponent(target).split("#");
    const other = file ? normalize(join(dirname(path), file)) : path;
    const content = other === path ? text : read(other);
    if (content === undefined) problems.push(`${path}:${line}: ${target} does not exist`);
    else if (anchor && other.endsWith(".md") && !headingAnchors(content).includes(anchor)) {
      problems.push(`${path}:${line}: no heading for ${target}`);
    }
  }
  return problems;
}

/** Why an example is wrong, or undefined. `scripts` are the npm scripts that exist. */
export function brokenExample(language, code, scripts, exists) {
  switch (language) {
    case "sh":
      for (const [, name] of code.matchAll(/\bnpm run ([\w:-]+)/g)) {
        if (!scripts.includes(name)) return `there is no script "${name}"`;
      }
      for (const [, file] of code.matchAll(/^ *(?:bash|node|python) +([\w./-]+\.\w+)/gm)) {
        if (!exists(file)) return `there is no file ${file}`;
      }
      return undefined;
    case "json":
      return reasonOf(() => JSON.parse(code));
    case "ts":
      return reasonOf(() => stripTypeScriptTypes(code));
    case "ts run":
      return reasonOf(() =>
        execFileSync("node", ["--input-type=module-typescript", "--eval", code], {
          encoding: "utf8",
          stdio: "pipe",
        }),
      );
    default:
      return undefined;
  }
}

function reasonOf(attempt) {
  try {
    attempt();
    return undefined;
  } catch (error) {
    const lines = String(error.stderr || error.message).split("\n");
    return lines.find((line) => /Error|expected|Expected/.test(line)) ?? lines[0];
  }
}

/** Only an address that is certainly gone is a problem. A site that is slow or shy is not. */
async function goneFromWeb(address) {
  for (const method of ["HEAD", "GET"]) {
    try {
      const response = await fetch(address, { method, signal: AbortSignal.timeout(15_000) });
      if (response.status !== 404 && response.status !== 410) return false;
    } catch (error) {
      if (error.cause?.code !== "ENOTFOUND") return false;
    }
  }
  return true;
}

async function main() {
  const list = ["ls-files", "-z", "--cached", "--others", "--exclude-standard", "*.md"];
  const listed = execFileSync("git", list, { encoding: "utf8" }).split("\0");
  // Lines in the log of BOARD.md are never corrected, so checking them would block everyone.
  const files = listed.filter((file) => file !== "BOARD.md" && existsSync(file));
  const scripts = Object.keys(JSON.parse(readFileSync("package.json", "utf8")).scripts);
  const read = (path) => {
    if (!existsSync(path)) return undefined;
    return path.endsWith(".md") ? readFileSync(path, "utf8") : "";
  };

  const problems = [];
  const web = new Map();
  let examples = 0;
  for (const file of files) {
    const text = readFileSync(file, "utf8");
    problems.push(...brokenLinks(file, text, read));
    for (const { line, target } of linksIn(text)) {
      if (/^https?:/.test(target)) web.set(target.replace(/#.*/, ""), `${file}:${line}`);
    }
    for (const { index, 3: language, 4: code } of text.matchAll(FENCE)) {
      examples++;
      const reason = brokenExample(language.trim(), code, scripts, existsSync);
      const line = text.slice(0, index).split("\n").length;
      if (reason) problems.push(`${file}:${line}: example: ${reason}`);
    }
  }
  if (process.argv.includes("--web")) {
    await Promise.all(
      [...web].map(async ([address, place]) => {
        if (await goneFromWeb(address)) problems.push(`${place}: ${address} is gone`);
      }),
    );
  }

  for (const problem of problems) console.error(problem);
  console.log(`docs: ${files.length} files, ${examples} examples, ${problems.length} problem(s)`);
  process.exit(problems.length ? 1 : 0);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) await main();
