import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { syntheticSky } from "../../tests/support/synthetic-sky.ts";
import { CHARTS, type Condition, evaluate, type Moment, momentAt, POINTS } from "../rules/index.ts";
import { anyCondition } from "../rules/testing/arbitrary.ts";
import type { Sign } from "../units/angle.ts";
import { interval, type UtcMs, utcMs } from "../units/instant.ts";
import { bruteForceWindows } from "./brute-force.ts";
import type { SearchSources } from "./readers.ts";
import { windowsWhere } from "./solve.ts";
import { everyMoment, fastSky, sourcesFor } from "./testing/fast-sky.ts";
import { covers, type Windows, windowsOf } from "./windows.ts";

const DAY = 86_400_000;

// 100,000 times faster: a day takes 864 ms, the Lagnam's D9 sign about 8 ms.
const PACE = 100_000;
const quick = sourcesFor(fastSky(syntheticSky(), PACE), PACE);
/** Stretches of about 2 days each, spread over the 200 years. */
const STRETCH = 2000;
const stretches = Array.from({ length: 24 }, (_, i) => {
  const start = utcMs(i * 2_600_000 + 12_345);
  const range = interval(start, utcMs(start + STRETCH));
  return { range, moments: everyMoment(quick.moment, range) };
});

/** Pieces taken from the sky at one instant, so that the board has a match there. */
function boardAt(moment: Moment, picks: readonly (readonly [number, number])[]): Condition {
  const pieces = new Map<string, Condition>();
  for (const [p, c] of picks) {
    const body = POINTS[p % POINTS.length] as (typeof POINTS)[number];
    const chart = CHARTS[c % CHARTS.length] as (typeof CHARTS)[number];
    const sign: Sign = moment.signIn(chart, moment.longitude(body));
    pieces.set(`${body} ${chart}`, { kind: "inSign", body, chart, signs: [sign] });
  }
  return { kind: "all", of: [...pieces.values()] };
}

/** Set BOARDS and SEED to look further than the everyday run does. */
const BOARDS = Number(process.env.BOARDS ?? 1000);
const SEED = Number(process.env.SEED ?? 20261224);

describe("SOLVE-002 the search equals a look at every single instant", () => {
  const compare = (condition: Condition, which: number): Windows => {
    const { range, moments } = stretches[which] as (typeof stretches)[number];
    const fast = windowsWhere(condition, windowsOf([range]), quick.search);
    expect(fast).toEqual(bruteForceWindows(condition, range.start, moments));
    return fast;
  };
  const stretch = fc.nat({ max: stretches.length - 1 });

  it("on random boards that have at least one match", { timeout: 60_000 }, async () => {
    let shortest = Number.POSITIVE_INFINITY;
    await fc.assert(
      fc.property(
        stretch,
        fc.nat({ max: STRETCH - 1 }),
        fc.array(fc.tuple(fc.nat({ max: 9 }), fc.nat({ max: 2 })), { minLength: 1, maxLength: 8 }),
        (which, at, picks) => {
          const { moments } = stretches[which] as (typeof stretches)[number];
          const found = compare(boardAt(moments[at] as Moment, picks), which);
          expect(found.length).toBeGreaterThan(0);
          for (const { start, end } of found) shortest = Math.min(shortest, end - start);
        },
      ),
      { numRuns: BOARDS, seed: SEED, endOnFailure: true },
    );
    // A window that a search by fixed steps would jump over.
    expect(shortest).toBe(1);
  });

  it("on random conditions of every kind, nested", { timeout: 60_000 }, async () => {
    await fc.assert(
      fc.property(anyCondition, stretch, (condition, which) => {
        compare(condition, which);
      }),
      { numRuns: BOARDS, seed: SEED, endOnFailure: true },
    );
  });
});

describe("at the real speed", () => {
  const sky = syntheticSky();
  const real = sourcesFor(sky);

  it("SOLVE-004 RULE-007 every edge is where the evaluator changes its answer", {
    timeout: 60_000,
  }, async () => {
    const anyRange = fc
      .tuple(
        fc.integer({ min: 1900, max: 2098 }),
        fc.nat({ max: 364 }),
        fc.integer({ min: 1, max: 90 }),
      )
      .map(([year, day, days]) => {
        const start = Date.UTC(year, 0, 1) + day * DAY;
        return interval(utcMs(start), utcMs(start + days * DAY));
      });
    await fc.assert(
      fc.property(
        anyCondition,
        anyRange,
        fc.array(fc.nat({ max: 999 }), { minLength: 20, maxLength: 20 }),
        (condition, range, samples) => {
          const holds = (at: number): boolean =>
            evaluate(condition, momentAt(real.moment, at as UtcMs)).holds;
          const found = windowsWhere(condition, windowsOf([range]), real.search);
          for (const { start, end } of found.slice(0, 20)) {
            expect(holds(start)).toBe(true);
            expect(holds(end - 1)).toBe(true);
            if (start > range.start) expect(holds(start - 1)).toBe(false);
            if (end < range.end) expect(holds(end)).toBe(false);
          }
          for (const sample of samples) {
            const at = utcMs(Math.floor(range.start + (sample / 1000) * (range.end - range.start)));
            expect(covers(found, at)).toBe(holds(at));
          }
        },
      ),
      { numRuns: 500, seed: SEED, endOnFailure: true },
    );
  });

  it("SOLVE-005 looks at the Lagnam only inside the windows that remain", () => {
    const asked: number[] = [];
    const watched: SearchSources = {
      ...real.search,
      lagnamAt: (at) => {
        asked.push(at);
        return (real.search.lagnamAt as (at: UtcMs) => never)(at);
      },
    };
    const range = windowsOf([interval(utcMs(Date.UTC(2026, 0, 1)), utcMs(Date.UTC(2027, 0, 1)))]);
    const moon: Condition = { kind: "inSign", body: "moon", chart: "D9", signs: [4 as Sign] };
    const lagnam: Condition = {
      kind: "inHouse",
      body: "moon",
      from: "lagnam",
      houses: [1] as never,
    };
    const remaining = windowsWhere(moon, range, watched);
    expect(asked).toEqual([]);
    // The Lagnam comes first in every list, and still waits for the Moon.
    for (const condition of [
      { kind: "all", of: [lagnam, moon] },
      { kind: "not", of: { kind: "any", of: [lagnam, { kind: "not", of: moon }] } },
      { kind: "atLeast", count: 2, of: [lagnam, moon] },
    ] satisfies Condition[]) {
      asked.length = 0;
      windowsWhere(condition, range, watched);
      expect(asked.length).toBeGreaterThan(100);
      expect(asked.filter((at) => !covers(remaining, utcMs(at)))).toEqual([]);
    }
  });

  it("gives separate windows when a planet turns back into a sign", () => {
    const jupiter: Condition = { kind: "inSign", body: "jupiter", chart: "D1", signs: [1 as Sign] };
    const visits = windowsWhere(jupiter, windowsOf([sky.range]), real.search);
    // It goes round about 17 times in 200 years, and comes back into the sign on some of them.
    expect(visits.length).toBeGreaterThan(20);
    const gaps = visits.slice(1).map(({ start }, i) => (start - (visits[i]?.end ?? 0)) / DAY);
    expect(Math.min(...gaps)).toBeLessThan(200);
    expect(Math.max(...gaps)).toBeGreaterThan(3000);
  });

  it("asks for a place when a condition needs one", () => {
    const { lagnamAt: _, ...nowhere } = real.search;
    const range = windowsOf([interval(utcMs(0), utcMs(DAY))]);
    const rising: Condition = { kind: "inSign", body: "lagnam", chart: "D1", signs: [1 as Sign] };
    expect(() => windowsWhere(rising, range, nowhere)).toThrow("needs a place");
  });
});
