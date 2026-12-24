import { createHash } from "node:crypto";
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/** The built site that the tests visit. */
export const SITE = process.env.ASTEROID_SITE ?? "dist";

export function copyOfSite(): string {
  const folder = mkdtempSync(join(tmpdir(), "asteroid-site-"));
  cpSync(SITE, folder, { recursive: true });
  return folder;
}

/** A copy of the site as a later build would make it, with `data-release` on its page. */
export function nextRelease(name: string): string {
  const folder = copyOfSite();
  const page = join(folder, "index.html");
  const html = readFileSync(page, "utf8").replace("<html", `<html data-release="${name}"`);
  writeFileSync(page, html);
  const hash = createHash("sha256").update(html).digest("base64");
  const worker = join(folder, "sw.js");
  const source = readFileSync(worker, "utf8")
    .replace(/version: "\w+"/, `version: "${name}"`)
    .replace(/"\.\/":"sha256-[^"]+"/, `"./":"sha256-${hash}"`);
  writeFileSync(worker, source);
  return folder;
}
