import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { readPack, type Sha256 } from "./pack.ts";
import { valueAt } from "./series.ts";

const FOLDER = "data/ephemeris";
const manifest = JSON.parse(readFileSync(`${FOLDER}/manifest.json`, "utf8"));
const bytes = new Uint8Array(readFileSync(`${FOLDER}/${manifest.file}`));
const sha256: Sha256 = async (data) => createHash("sha256").update(data).digest("hex");

async function outcome(changed: unknown, data = bytes): Promise<string> {
  const result = await readPack(changed, data, sha256);
  return result.ok ? "loaded" : result.reason;
}

/** The manifest with one series changed. */
function withSeries(name: string, change: object): unknown {
  const series = manifest.series.map((entry: { name: string }) =>
    entry.name === name ? { ...entry, ...change } : entry,
  );
  return { ...manifest, series };
}

it("EPH-006 loads the committed pack with its version and range", async () => {
  const result = await readPack(manifest, bytes, sha256);
  if (!result.ok) throw new Error(result.message);
  expect(result.pack.version).toBe(manifest.version);
  expect(result.pack.range.start).toBeLessThan(Date.UTC(1899, 10, 27));
  expect(result.pack.range.end).toBeGreaterThan(Date.UTC(2100, 0, 4));
});

it("BUD-005 the pack is at most 1 MiB", () => {
  expect(bytes.length).toBeLessThanOrEqual(1024 * 1024);
});

describe("EPH-006 refuses", () => {
  it("EPH-006 a file with one changed bit, wherever it is", async () => {
    for (const at of [0, bytes.length >> 1, bytes.length - 1]) {
      const damaged = bytes.slice();
      damaged[at] = (damaged[at] as number) ^ 1;
      expect(await outcome(manifest, damaged)).toBe("hash");
    }
  });

  it("EPH-006 a file that is cut short or too long", async () => {
    expect(await outcome(manifest, bytes.slice(0, -1))).toBe("hash");
    expect(await outcome(manifest, new Uint8Array([...bytes, 0]))).toBe("hash");
  });

  it("EPH-006 the right bytes when the manifest names another hash", async () => {
    expect(await outcome({ ...manifest, sha256: "0".repeat(64) })).toBe("hash");
  });

  it.each([
    ["nothing", null],
    ["no hash", { ...manifest, sha256: undefined }],
    ["no version", { ...manifest, version: "" }],
    ["no range", { ...manifest, range: undefined }],
    ["a range that is not a time", { ...manifest, range: { start: "soon", end: "later" } }],
    ["a range that runs backwards", { ...manifest, range: { start: "2100", end: "1900" } }],
    ["no series list", { ...manifest, series: {} }],
    ["a missing body", { ...manifest, series: manifest.series.slice(1) }],
    ["no pieces", withSeries("moon", { pieces: 0 })],
    ["a part of a term", withSeries("moon", { terms: 11.5 })],
    ["more wide terms than terms", withSeries("moon", { wideTerms: 13 })],
    ["a series past the end of the file", withSeries("deltaT", { byteOffset: bytes.length - 1 })],
    ["a series that ends too early", withSeries("sun", { pieces: 2285 })],
    ["a series that starts too late", { ...manifest, epoch: "1899-11-10T00:00:01Z" }],
  ])("EPH-006 a manifest with %s", async (_, changed) => {
    expect(await outcome(changed)).toBe("manifest");
  });
});

it("does not hide a failure of the hash function itself", async () => {
  const broken: Sha256 = async () => {
    throw new Error("no crypto here");
  };
  await expect(readPack(manifest, bytes, broken)).rejects.toThrow("no crypto here");
});

it("reads bytes that start in the middle of a larger buffer", async () => {
  const shifted = new Uint8Array(bytes.length + 3);
  shifted.set(bytes, 3);
  expect(await outcome(manifest, shifted.subarray(3))).toBe("loaded");
});

it("EPH-002 pieces meet exactly, so no body jumps back where they join", async () => {
  const result = await readPack(manifest, bytes, sha256);
  if (!result.ok) throw new Error(result.message);
  for (const [name, series] of Object.entries(result.pack.series)) {
    const { pieceMs, terms, coefficients } = series;
    let widest = 0;
    for (let piece = 1; piece < coefficients.length / terms; piece++) {
      // At the end of a piece every polynomial is 1, so the value there is the plain sum.
      const before = coefficients
        .subarray((piece - 1) * terms, piece * terms)
        .reduce((sum, coefficient) => sum + coefficient, 0);
      const gap = Math.abs(before - valueAt(series, piece * pieceMs)) % 1_296_000_000;
      widest = Math.max(widest, gap);
    }
    expect(widest, name).toBe(0);
  }
});
