// Fails when a key, a personal detail or a private file is in the repository (PRIV-005).
// Looks at every file Git knows or would add, and at every line added since origin/main, because
// a line that was removed again is still public in the history.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const PRIVATE_FILE = /(^|\/)(PLAN\.md|\.env(\..+)?|id_(rsa|ed25519|ecdsa)|.+\.(pem|key|p12|pfx))$/;

const KEYS = [
  ["private key", /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ["GitHub token", /\b(gh[pousr]_[A-Za-z0-9]{36}|github_pat_[A-Za-z0-9_]{30})/],
  ["cloud key", /\b(AKIA[0-9A-Z]{16}|AIza[\w-]{35})/],
  ["service key", /\b(sk-[\w-]{20}|xox[abeprs]-[\w-]{10}|npm_[A-Za-z0-9]{36}|glpat-[\w-]{20})/],
  ["signed token", /\beyJ[\w-]{10,}\.eyJ[\w-]{10,}\./],
  ["password", /\b(password|passwd|secret|token|api_?key)["']?\s*[:=]\s*["'][^"'\s$]{12,}["']/i],
];
// Packed data is one long line of all kinds of signs, where these would be found by chance.
const PACKED = 1000;
const PERSONAL = [
  ["personal folder", /(^|[\s"'`(=:])(\/(home|Users|media)\/[a-z][\w.-]*\/|[A-Z]:\\Users\\\w)/],
  ["e-mail address", /[\w.+-]+@(?!example\.|users\.noreply\.)[\w-]+(\.[\w-]+)*\.[a-z]{2,}\b/i],
  ["phone number", /(^|[^\d.])\+\d{2}[ -]?\d{5}[ -]?\d{5}\b/],
];

// A date and a time close to a word for birth. Real ones never belong here, and invented ones
// must say so nearby, for the next reader as much as for this check.
const BIRTH = /\b(born|birth\w*|dob|natal)\b|பிறந்த|பிறப்பு/i;
const DATE = /\b(18|19|20)\d\d-\d\d-\d\d\b|\b\d{1,2}[/.]\d{1,2}[/.](18|19|20)\d\d\b/;
const TIME = /\b\d{1,2}:\d\d\b/;
const INVENTED = /\b(invented|made-up|fictional)\b/i;
const NEAR = 3;

const named = (patterns, line) =>
  patterns.filter(([, pattern]) => pattern.test(line)).map(([name]) => name);
const inLine = (line) => [
  ...named(KEYS, line),
  ...(line.length > PACKED ? [] : named(PERSONAL, line)),
];

/** Every problem in one text, as `line: what`. */
export function findPrivateData(text) {
  // The time stamp of a line in the log of BOARD.md is not part of what it says.
  const lines = text.replaceAll(/^- [\d-]+ [\d:]+ \|/gm, "").split("\n");
  const problems = [];
  lines.forEach((line, at) => {
    for (const name of inLine(line)) problems.push(`${at + 1}: ${name}`);
    if (!BIRTH.test(line)) return;
    const after = lines.slice(at, at + NEAR + 1).join("\n");
    const around = lines.slice(Math.max(0, at - NEAR), at + NEAR + 1).join("\n");
    if (DATE.test(after) && TIME.test(after) && !INVENTED.test(around)) {
      problems.push(`${at + 1}: birth date and time; if it is made up, write "invented" beside it`);
    }
  });
  return problems;
}

export const isPrivateFile = (path) => PRIVATE_FILE.test(path);

const git = (...args) =>
  execFileSync("git", args, { encoding: "utf8", maxBuffer: 512 * 1024 * 1024 });

function main() {
  const problems = [];
  const files = git("ls-files", "-z", "--cached", "--others", "--exclude-standard").split("\0");
  for (const file of new Set(files)) {
    if (!file) continue;
    if (isPrivateFile(file)) problems.push(`${file}: private file`);
    let text;
    try {
      text = readFileSync(file, "utf8");
    } catch {
      continue; // Deleted in the working tree, or a link to a folder.
    }
    if (text.includes("\0")) continue;
    for (const problem of findPrivateData(text)) problems.push(`${file}:${problem}`);
  }

  // Birth details need their surroundings, so in the history only single lines are checked.
  const base = git("branch", "--remotes", "--list", "origin/main").trim();
  const added = base
    ? git("log", "-p", "--no-color", "--format=commit %h", "origin/main..HEAD")
    : "";
  let commit = "";
  for (const line of added.split("\n")) {
    if (line.startsWith("commit ")) commit = line.slice(7);
    if (!line.startsWith("+") || line.startsWith("+++")) continue;
    for (const name of inLine(line.slice(1))) problems.push(`commit ${commit}: ${name}`);
  }

  for (const problem of new Set(problems)) console.error(problem);
  console.log(`private data: ${problems.length} problem(s)`);
  process.exit(problems.length ? 1 : 0);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) main();
