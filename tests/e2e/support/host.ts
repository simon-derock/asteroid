// Serves a folder the way free static hosting does: from a sub-path, with a plain 404 for an
// unknown address, compressed, and without security headers. `vite preview` answers unknown addresses with
// the start page, which would hide a missing file.
//
//   node tests/e2e/support/host.ts dist 4173
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { extname, join, normalize, sep } from "node:path";
import { gzipSync } from "node:zlib";

const BASE = "/asteroid/";
const TYPES: Readonly<Record<string, string>> = {
  ".css": "text/css",
  ".html": "text/html",
  ".js": "text/javascript",
  ".json": "application/json",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".webmanifest": "application/manifest+json",
  ".woff2": "font/woff2",
};

export interface Host {
  /** Where the site starts, with a slash at the end. */
  readonly address: string;
  /** Every path that was asked for, in order. */
  readonly asked: readonly string[];
  /** From now on serves another folder, as after publishing a new release. */
  publish(folder: string): void;
  /** Closes every connection. The address no longer answers. */
  close(): Promise<void>;
}

export async function startHost(folder: string, port = 0): Promise<Host> {
  let root = folder;
  const asked: string[] = [];
  const server = createServer((request, response) => {
    const { pathname } = new URL(request.url ?? "/", "http://localhost");
    asked.push(pathname);
    const inside = normalize(decodeURIComponent(pathname.slice(BASE.length)));
    if (!pathname.startsWith(BASE) || inside.startsWith(`..${sep}`)) {
      response.writeHead(404).end();
      return;
    }
    const file = inside === "." ? "index.html" : inside;
    try {
      const content = readFileSync(join(root, file));
      const type = TYPES[extname(file)] ?? "application/octet-stream";
      const headers = { "content-type": type, "cache-control": "max-age=600" };
      if (/\.(png|woff2)$/.test(file)) response.writeHead(200, headers).end(content);
      else
        response.writeHead(200, { ...headers, "content-encoding": "gzip" }).end(gzipSync(content));
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise<void>((resolve) => {
    server.listen(port, "localhost", resolve);
  });
  return {
    address: `http://localhost:${(server.address() as AddressInfo).port}${BASE}`,
    asked,
    publish: (next) => {
      root = next;
    },
    close: () =>
      new Promise((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
      }),
  };
}

if (import.meta.main) {
  const [folder = "dist", port = "4173"] = process.argv.slice(2);
  console.log((await startHost(folder, Number(port))).address);
}
