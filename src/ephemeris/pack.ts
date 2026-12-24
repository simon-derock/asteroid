import { type Interval, interval, utcMs } from "../units/instant.ts";
import type { Series } from "./series.ts";

const DAY_MS = 86_400_000;

/** `deltaT` is Terrestrial Time minus UT1, in milliseconds. The rest are longitudes. */
type SeriesName = "sun" | "moon" | "mercury" | "venus" | "mars" | "jupiter" | "saturn" | "deltaT";

export interface Pack {
  readonly version: string;
  /** In UTC. Every series reaches at least a day further at both ends. */
  readonly range: Interval;
  /** The start of every series, on the series' own time scale. */
  readonly epochMs: number;
  readonly series: Readonly<Record<SeriesName, Series>>;
}

/** Hashes bytes to lower-case hexadecimal. Passed in, because hashing belongs to the platform. */
export type Sha256 = (bytes: Uint8Array) => Promise<string>;

export type PackResult =
  | { readonly ok: true; readonly pack: Pack }
  | { readonly ok: false; readonly reason: "manifest" | "hash"; readonly message: string };

/** Refuses anything but the exact bytes that the manifest describes (EPH-006). */
export async function readPack(
  manifest: unknown,
  bytes: Uint8Array,
  sha256: Sha256,
): Promise<PackResult> {
  try {
    const fields = record(manifest);
    const expected = text(fields.sha256);
    const found = await sha256(bytes);
    if (found !== expected) {
      return { ok: false, reason: "hash", message: `expected ${expected}, found ${found}` };
    }
    return { ok: true, pack: decode(fields, bytes) };
  } catch (error) {
    if (!(error instanceof ManifestError)) throw error;
    return { ok: false, reason: "manifest", message: error.message };
  }
}

class ManifestError extends Error {}

function decode(manifest: Fields, bytes: Uint8Array): Pack {
  const range = record(manifest.range);
  const start = time(range.start);
  const end = time(range.end);
  if (end <= start) throw new ManifestError("the range ends before it starts");
  const epochMs = time(manifest.epoch);
  if (!Array.isArray(manifest.series)) throw new ManifestError("series is not a list");
  const entries = manifest.series.map(record);

  const read = (name: SeriesName): Series => {
    const entry = entries.find((candidate) => candidate.name === name);
    if (!entry) throw new ManifestError(`no series for ${name}`);
    const pieces = count(entry.pieces);
    const pieceMs = count(entry.pieceDays) * DAY_MS;
    if (epochMs > start - DAY_MS || epochMs + pieces * pieceMs < end + DAY_MS) {
      throw new ManifestError(`${name} does not cover the range`);
    }
    const terms = count(entry.terms);
    return { pieceMs, terms, coefficients: readTerms(bytes, entry, pieces, terms) };
  };
  return {
    version: text(manifest.version),
    range: interval(utcMs(start), utcMs(end)),
    epochMs,
    series: {
      sun: read("sun"),
      moon: read("moon"),
      mercury: read("mercury"),
      venus: read("venus"),
      mars: read("mars"),
      jupiter: read("jupiter"),
      saturn: read("saturn"),
      deltaT: read("deltaT"),
    },
  };
}

/**
 * The file goes term by term: the first term of every piece, then the second, and so on, with
 * `wideTerms` terms in 32 bits and the rest in 16. Lookups need the terms of a piece together.
 */
function readTerms(bytes: Uint8Array, entry: Fields, pieces: number, terms: number): Float64Array {
  const wide = count(entry.wideTerms);
  const start = whole(entry.byteOffset);
  const size = pieces * (4 * wide + 2 * (terms - wide));
  if (wide > terms || start + size > bytes.byteLength) {
    throw new ManifestError(`${entry.name} does not fit in the file`);
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset + start, size);
  const coefficients = new Float64Array(pieces * terms);
  let at = 0;
  for (let term = 0; term < terms; term++) {
    const isWide = term < wide;
    for (let piece = 0; piece < pieces; piece++) {
      coefficients[piece * terms + term] = isWide
        ? view.getInt32(at, true)
        : view.getInt16(at, true);
      at += isWide ? 4 : 2;
    }
  }
  return coefficients;
}

type Fields = Readonly<Record<string, unknown>>;

function record(value: unknown): Fields {
  if (typeof value !== "object" || value === null) throw new ManifestError("not an object");
  return value as Fields;
}

function text(value: unknown): string {
  if (typeof value !== "string" || value === "") throw new ManifestError(`not a text: ${value}`);
  return value;
}

function whole(value: unknown): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) {
    throw new ManifestError(`not a whole number: ${value}`);
  }
  return value;
}

function count(value: unknown): number {
  const found = whole(value);
  if (found === 0) throw new ManifestError("a count is zero");
  return found;
}

function time(value: unknown): number {
  const found = Date.parse(text(value));
  if (Number.isNaN(found)) throw new ManifestError(`not a time: ${value}`);
  return found;
}
