// Speed budgets, judged by how often the planets have to be calculated. The time on a clock
// changes with the machine, and this number does not. Clock time is measured on the reference
// phone before a release.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { loadSky } from "../src/ephemeris/index.ts";
import {
  openIndex,
  search,
  sourcesAt,
  squaresFor,
  windowsOf,
  wishesOf,
} from "../src/solver/index.ts";

let real;
beforeAll(async () => {
  const loaded = await loadSky(
    JSON.parse(readFileSync("data/ephemeris/manifest.json", "utf8")),
    readFileSync("data/ephemeris/planets.bin"),
    async (bytes) => createHash("sha256").update(bytes).digest("hex"),
  );
  if (!loaded.ok) throw new Error(loaded.message);
  real = loaded.sky;
});

/** Runs `work` twice on one index: first with nothing known, then with everything remembered. */
function skyCalls(work) {
  let calls = 0;
  const counted = (ask) => (body, at) => {
    calls++;
    return ask(body, at);
  };
  const sky = {
    ...real,
    siderealLongitude: counted(real.siderealLongitude),
    exactSiderealLongitude: counted(real.exactSiderealLongitude),
  };
  const sources = sourcesAt(openIndex(sky));
  work(sources);
  const first = calls;
  work(sources);
  return { first, again: calls - first };
}

const piece = (body, sign, chart = "D1") => ({ body, chart, sign, wish: "must" });
const years = (from, to) => windowsOf([{ start: Date.UTC(from, 0, 1), end: Date.UTC(to, 0, 1) }]);

describe("BUD-004 three planets over 200 years", () => {
  // Counted on 2026-12-24, with a tenth to spare.
  it.each([
    ["three slow planets", [piece("jupiter", 4), piece("saturn", 7), piece("mars", 10)], 55_000],
    ["the Moon in D1", [piece("sun", 1), piece("moon", 2), piece("mars", 10)], 86_000],
    ["the Moon in D9", [piece("moon", 4, "D9"), piece("mars", 7), piece("venus", 10)], 198_000],
  ])("BUD-004 %s", (_name, pieces, limit) => {
    const query = { boards: [wishesOf(pieces)], within: years(1900, 2100) };
    const { first, again } = skyCalls((sources) => search(query, sources));
    expect(first).toBeGreaterThan(0);
    expect(first).toBeLessThanOrEqual(limit);
    // Once the index is filled, a search calculates no planet at all.
    expect(again).toBe(0);
  });
});

describe("BUD-003 squares after picking up a piece", () => {
  const others = [piece("jupiter", 4), piece("sun", 7), piece("venus", 7)];
  it.each([
    ["moon", 1, 2_700],
    ["mars", 1, 7_400],
    ["mercury", 1, 12_000],
    ["mercury", 10, 60_000],
  ])("BUD-003 %s with three others over %i year(s)", (body, length, limit) => {
    const within = years(2026, 2026 + length);
    const { first, again } = skyCalls((sources) => squaresFor(body, others, within, sources));
    expect(first).toBeGreaterThan(0);
    expect(first).toBeLessThanOrEqual(limit);
    expect(again).toBeLessThanOrEqual(100);
  });
});
