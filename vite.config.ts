import { createHash } from "node:crypto";
import { globSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

// Only the app's own files may load or be contacted (PRIV-001). It is a <meta> tag because free
// static hosting cannot set headers. The tag cannot express frame-ancestors, so that is left out.
const POLICY = [
  "default-src 'none'",
  "script-src 'self'",
  "worker-src 'self'",
  "connect-src 'self'",
  "style-src 'self'",
  "font-src 'self'",
  "img-src 'self'",
  "manifest-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
].join("; ");

// The page is stored under its folder, because some hosts redirect index.html to it and a
// browser refuses a stored redirect.
const HOME = "index.html";

/** Adds the policy to the built page. The dev server is left out: it needs inline scripts. */
function contentSecurityPolicy(): Plugin {
  return {
    name: "asteroid:content-security-policy",
    apply: "build",
    transformIndexHtml: () => [
      {
        tag: "meta",
        attrs: { "http-equiv": "Content-Security-Policy", content: POLICY },
        injectTo: "head-prepend",
      },
    ],
  };
}

/** Writes the list of built files and their hashes into the service worker (PRIV-003). */
function offlineRelease(): Plugin {
  return {
    name: "asteroid:offline-release",
    apply: "build",
    writeBundle({ dir }) {
      if (!dir) throw new Error("the build has no output folder");
      const files: Record<string, string> = {};
      for (const file of globSync("**/*", { cwd: dir }).sort()) {
        const path = join(dir, file);
        if (file === "sw.js" || statSync(path).isDirectory()) continue;
        const hash = createHash("sha256").update(readFileSync(path)).digest("base64");
        files[file === HOME ? "./" : file.replaceAll("\\", "/")] = `sha256-${hash}`;
      }
      const list = JSON.stringify(files);
      const version = createHash("sha256").update(list).digest("hex").slice(0, 16);
      const worker = join(dir, "sw.js");
      const source = readFileSync(worker, "utf8");
      const filled = source.replace(
        /^const RELEASE = .*;$/m,
        () => `const RELEASE = { version: "${version}", files: ${list} };`,
      );
      if (filled === source) throw new Error("public/sw.js has no RELEASE line to fill in");
      writeFileSync(worker, filled);
    },
  };
}

/** Runs the interface on invented answers: in unit tests and in `vite build --mode fake` only. */
export function fakeEngine(): Plugin {
  const file = (path: string) => join(import.meta.dirname, "src/app", path);
  return {
    name: "asteroid:fake-engine",
    enforce: "pre",
    async resolveId(source, importer) {
      if (!importer || !source.endsWith("/engine.ts")) return null;
      const found = await this.resolve(source, importer, { skipSelf: true });
      return found?.id === file("engine.ts") ? file("fake/source.ts") : null;
    },
  };
}

export default defineConfig(({ mode }) => ({
  // Relative, so one build works at /, at /asteroid/ and at any other path.
  base: "./",
  plugins: [
    react(),
    contentSecurityPolicy(),
    offlineRelease(),
    ...(mode === "fake" ? [fakeEngine()] : []),
  ],
  worker: { format: "es" },
  build: {
    outDir: mode === "fake" ? ".cache/fake-site" : "dist",
    // Every asset stays a file: the policy allows no data: addresses, and each file name holds
    // a hash of its content.
    assetsInlineLimit: 0,
    license: { fileName: "third-party-licences.md" },
  },
}));
