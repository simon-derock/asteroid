import { beforeEach, describe, expect, it } from "vitest";
import { syntheticSky } from "../../tests/support/synthetic-sky.ts";
import type { Sky } from "../ephemeris/sky.ts";
import { POINTS } from "../rules/index.ts";
import { sign } from "../units/angle.ts";
import { interval, type UtcMs, utcMs } from "../units/instant.ts";
import { type Piece, search, squaresFor, windowsOf, wishesOf } from "./index.ts";
import { sourcesFor } from "./testing/fast-sky.ts";

// Machines differ, so the budgets are watched by counting how often a position is looked up.
// That is nearly all of the work. Times on the reference phone are measured before a release.

const sky = syntheticSky();
let looks = 0;
const counted: Sky = {
  ...sky,
  exactSiderealLongitude: (body, at) => {
    looks += 1;
    return sky.exactSiderealLongitude(body, at);
  },
};
const within = windowsOf([sky.range]);
const piece = (body: Piece["body"], at: number): Piece => ({
  body,
  chart: "D1",
  sign: sign(at),
  wish: "must",
});
const three = [piece("jupiter", 4), piece("sun", 7), piece("moon", 2)];

describe("work over 200 years", () => {
  beforeEach(() => {
    looks = 0;
  });

  it("BUD-004 a first search for three planets works out only what it needs", () => {
    const { search: sources } = sourcesFor(counted);
    const query = { boards: [wishesOf(three)], within };
    expect(search(query, sources).length).toBeGreaterThan(0);
    // The Moon alone changes sign 32,000 times. At seven looks each that would be 225,000.
    expect(looks).toBeLessThan(60_000);
    looks = 0;
    search(query, sources);
    expect(looks).toBe(0);
  });

  it("BUD-003 picking up a piece looks up a few hundred positions once the index is filled", () => {
    const { search: sources } = sourcesFor(counted);
    for (const body of POINTS) squaresFor(body, three, within, sources);
    for (const body of POINTS) {
      looks = 0;
      squaresFor(body, three, within, sources);
      expect(looks, body).toBeLessThan(600);
    }
  });

  it("BUD-003 a Lagnam on the board is worked out once for all nine pieces", () => {
    const { search: sources } = sourcesFor(counted);
    const { lagnamAt } = sources;
    let risings = 0;
    const watched = {
      ...sources,
      lagnamAt: (at: UtcMs) => {
        risings += 1;
        return (lagnamAt as NonNullable<typeof lagnamAt>)(at);
      },
    };
    const year = windowsOf([interval(utcMs(Date.UTC(2026, 0, 1)), utcMs(Date.UTC(2027, 0, 1)))]);
    const lagnam: Piece = { body: "lagnam", chart: "D9", sign: sign(4), wish: "must" };
    const nine = POINTS.filter((body) => body !== "ketu");
    for (const body of nine) squaresFor(body, [lagnam], year, watched);
    // 18 changes a day, at three to four looks each.
    expect(risings).toBeLessThan(366 * 18 * 4.5);
    [looks, risings] = [0, 0];
    for (const body of nine) squaresFor(body, [lagnam], year, watched);
    // Only the parts of a block at both ends of the year are looked at again.
    expect(risings).toBeLessThan(9 * 500);
    expect(looks).toBeLessThan(9 * 500);
  });

  it("the whole index stays small", () => {
    const { search: sources } = sourcesFor(counted);
    const facts = POINTS.flatMap((body) =>
      body === "lagnam" || body === "moon"
        ? []
        : (["D1", "D9", "D10"] as const).map((chart) => ({ kind: "sign", body, chart }) as const),
    );
    for (const _ of sources.index.prepare(facts, sky.range)) {
      // Each step fills one block.
    }
    expect(sources.index.bytes).toBeLessThan(2.5 * 1024 * 1024);
    expect(looks).toBeLessThan(2_500_000);
  });
});
