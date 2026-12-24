import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { checkManifest, checkPackages, checkPython, isAllowed } from "./licences.mjs";

describe("packages", () => {
  it("DATA-002 reads licence expressions", () => {
    const allowed = ["MIT", "ISC"];
    expect(isAllowed("MIT", allowed)).toBe(true);
    expect(isAllowed("(MIT OR GPL-3.0-only)", allowed)).toBe(true);
    expect(isAllowed("MIT AND ISC", allowed)).toBe(true);
    expect(isAllowed("MIT AND GPL-3.0-only", allowed)).toBe(false);
    // Not understood means not approved.
    expect(isAllowed("(MIT OR GPL-3.0-only) AND GPL-3.0-only", allowed)).toBe(false);
  });

  it("DATA-002 refuses AGPL, GPL and unknown licences", () => {
    const packages = {
      "": { license: "Apache-2.0" },
      "node_modules/good": { license: "MIT" },
      "node_modules/copyleft": { license: "AGPL-3.0-only", dev: true },
      "node_modules/silent": {},
    };
    expect(checkPackages({ packages })).toEqual([
      "node_modules/copyleft: AGPL-3.0-only is not approved",
      "node_modules/silent: no licence recorded",
    ]);
  });

  it("DATA-002 is stricter for code that reaches the user", () => {
    const one = (extra) => ({ packages: { "node_modules/x": { license: "MPL-2.0", ...extra } } });
    expect(checkPackages(one({ dev: true }))).toEqual([]);
    expect(checkPackages(one({}))).toHaveLength(1);
  });

  it("DATA-001 wants a licence for every Python package", () => {
    const lock = '[[package]]\nname = "numpy"\n\n[[package]]\nname = "surprise"\n';
    expect(checkPython(lock)).toEqual(["uv.lock: surprise has no licence in tools/licences.mjs"]);
  });
});

describe("data", () => {
  const content = Buffer.from("[]");
  const good = {
    file: "a.json",
    version: "1",
    origin: "https://example.org",
    licence: "CC0 1.0",
    sha256: createHash("sha256").update(content).digest("hex"),
  };

  it("DATA-001 accepts a recorded licence, origin, version and hash", () => {
    expect(checkManifest(good, content)).toEqual([]);
  });

  it("DATA-001 refuses a missing field, file or a changed file", () => {
    expect(checkManifest({ ...good, version: "" }, content)).toEqual(["no version"]);
    expect(checkManifest({ ...good, origin: undefined }, content)).toEqual(["no origin"]);
    expect(checkManifest(good, undefined)).toEqual(["a.json is missing"]);
    expect(checkManifest(good, Buffer.from("[1]"))).toEqual([
      "a.json does not have the hash in the manifest",
    ]);
  });

  it("DATA-002 refuses non-commercial and unknown terms, in any of the sources", () => {
    const { origin, licence, ...file } = good;
    const sources = [
      { name: "one", origin, licence },
      { name: "two", origin, licence: "CC BY-NC 4.0" },
      { name: "three", origin, licence: "unknown" },
    ];
    expect(checkManifest({ ...file, sources }, content)).toEqual([
      'two: licence "CC BY-NC 4.0" is not approved',
      'three: licence "unknown" is not approved',
    ]);
  });

  it("DATA-002 refuses unknown terms in one part of a file", () => {
    const part = { origin: good.origin, licence: "MIT. Terms of the table inside: unknown" };
    expect(checkManifest({ ...good, clock: part }, content)).toEqual([
      'clock: licence "MIT. Terms of the table inside: unknown" is not approved',
    ]);
    expect(checkManifest({ ...good, clock: { ...part, licence: "MIT" } }, content)).toEqual([]);
  });
});
