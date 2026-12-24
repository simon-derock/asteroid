import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { syntheticSky } from "../../tests/support/synthetic-sky.ts";
import { BODIES } from "../ephemeris/sky.ts";
import { CHARTS, type Chart, type Moment, POINTS, type Point } from "../rules/index.ts";
import { signIn } from "../rules/testing/stand-ins.ts";
import { FULL_CIRCLE_MAS, type Mas, SIGN_MAS, type Sign, sign, wrapMas } from "../units/angle.ts";
import { interval, utcMs } from "../units/instant.ts";
import { search } from "./search.ts";
import { type Blocked, linkedSigns, type Piece, squaresFor, wishesOf } from "./squares.ts";
import {
  anyInstant,
  anyPicks,
  BOARDS,
  LONG,
  PACE,
  SEED,
  type Stretch,
  stretchesOf,
} from "./testing/boards.ts";
import { fastSky, sourcesFor } from "./testing/fast-sky.ts";
import { type Windows, windowsOf } from "./windows.ts";

const sky = syntheticSky();
const quick = sourcesFor(fastSky(sky, PACE), PACE);
const stretches = stretchesOf(quick, 12);
const real = sourcesFor(sky);

const SIGNS = Array.from({ length: 12 }, (_, i) => sign(i + 1));
const opposite = (from: number): Sign => sign(((from + 5) % 12) + 1);
const years = (from: number, to: number): Windows =>
  windowsOf([interval(utcMs(Date.UTC(from, 0, 1)), utcMs(Date.UTC(to, 0, 1)))]);
const piece = (body: Point, chart: Chart, at: number, wish: Piece["wish"] = "must"): Piece => ({
  body,
  chart,
  sign: sign(at),
  wish,
});

/** Rahu and Ketu are one piece here, so Ketu is read as the opposite of Rahu. */
function signAt(moment: Moment, body: Point, chart: Chart): Sign {
  if (body === "ketu") return opposite(signAt(moment, "rahu", chart));
  return signIn(chart, moment.longitude(body));
}

const anyBoard = fc
  .record({
    which: fc.nat({ max: stretches.length - 1 }),
    groups: fc.array(fc.tuple(anyInstant, anyPicks(2)), { maxLength: 2 }),
    body: fc.constantFrom(...POINTS),
    chart: fc.constantFrom(...CHARTS),
  })
  .map(({ which, groups, body, chart }) => {
    const stretch = stretches[which] as Stretch;
    const pieces = new Map<string, Piece>();
    for (const [at, picks] of groups) {
      for (const [p, c] of picks) {
        const point = POINTS[p] as Point;
        const where = CHARTS[c] as Chart;
        const key = `${point === "ketu" ? "rahu" : point} ${where}`;
        pieces.set(key, piece(point, where, signAt(stretch.moments[at] as Moment, point, where)));
      }
    }
    return { stretch, pieces: [...pieces.values()], body, chart };
  });

describe("BOARD-002 squares with the number of matches for each", () => {
  it("equal a look at every instant, and every reason is true", LONG, async () => {
    const seen = new Set<Blocked["kind"]>();
    await fc.assert(
      fc.property(anyBoard, ({ stretch: { range, moments }, pieces, body, chart }) => {
        const same = (a: Point, b: Point) =>
          (a === "ketu" ? "rahu" : a) === (b === "ketu" ? "rahu" : b);
        const others = pieces.filter((p) => !same(p.body, body) || p.chart !== chart);
        const holds = (p: Piece, moment: Moment) => signAt(moment, p.body, p.chart) === p.sign;
        // The sign at every instant at which the other pieces fit, and 0 elsewhere.
        const signs = moments.map((moment) =>
          others.every((p) => holds(p, moment)) ? signAt(moment, body, chart) : 0,
        );
        const everywhere = new Set(moments.map((moment) => signAt(moment, body, chart)));
        const { charts } = squaresFor(body, pieces, windowsOf([range]), quick.search);
        for (const { sign, windows, blocked } of charts[chart]) {
          expect(windows).toBe(signs.filter((s, i) => s === sign && signs[i - 1] !== sign).length);
          if (blocked === undefined) continue;
          seen.add(blocked.kind);
          const meets = (p: Piece) =>
            moments.some((m) => holds(p, m) && signAt(m, body, chart) === sign);
          switch (blocked.kind) {
            case "linkedChart":
              expect(others.filter((p) => same(p.body, body)).map((p) => p.chart)).toEqual(
                blocked.charts,
              );
              break;
            case "staysNear":
              expect(others.some((p) => p.body === blocked.body && p.chart === "D1")).toBe(true);
              break;
            case "notInRange":
              expect(everywhere.has(sign)).toBe(false);
              expect(new Set(blocked.visits)).toEqual(everywhere);
              break;
            case "othersNeverMeet":
              expect(signs.every((s) => s === 0)).toBe(true);
              break;
            case "neverWith":
              expect(blocked.pieces.length).toBeGreaterThan(0);
              expect(blocked.pieces.some(meets)).toBe(false);
              break;
            case "neverWithAll":
              expect(others.every(meets)).toBe(true);
          }
        }
      }),
      { numRuns: BOARDS, seed: SEED, endOnFailure: true },
    );
    expect([...seen].sort()).toEqual([
      "linkedChart",
      "neverWith",
      "neverWithAll",
      "notInRange",
      "othersNeverMeet",
      "staysNear",
    ]);
  });

  it("agree with a search once the piece is put down", () => {
    const pieces = [piece("jupiter", "D1", 4), piece("sun", "D1", 7)];
    const within = years(1950, 2000);
    const { charts } = squaresFor("moon", pieces, within, real.search);
    for (const chart of ["D1", "D9"] as const) {
      const square = charts[chart][2];
      const board = wishesOf([...pieces, piece("moon", chart, 3)]);
      const found = search({ boards: [board], within }, real.search);
      expect(square?.windows).toBe(found.length);
      expect(found.length).toBeGreaterThan(0);
    }
  });
});

describe("BOARD-003 an unavailable square gives its reason as data", () => {
  it("Mercury stays near the Sun", () => {
    const { charts } = squaresFor(
      "mercury",
      [piece("sun", "D1", 1)],
      years(1950, 1951),
      real.search,
    );
    expect(charts.D1[6]?.blocked).toEqual({ kind: "staysNear", body: "sun", degrees: 28 });
    // Two signs away there is a whole sign, 30 degrees, in between.
    expect(charts.D1[2]?.blocked?.kind).toBe("staysNear");
    expect(charts.D1[1]?.blocked?.kind).not.toBe("staysNear");
  });

  it("and so does the Sun when Mercury is on the board, across the end of Meenam", () => {
    const { charts } = squaresFor(
      "sun",
      [piece("mercury", "D1", 12)],
      years(1950, 1951),
      real.search,
    );
    const near = charts.D1.filter(({ blocked }) => blocked?.kind !== "staysNear");
    expect(near.map(({ sign }) => sign)).toEqual([1, 11, 12]);
  });

  it("a slow planet lists the signs it does reach", () => {
    const { charts, locked } = squaresFor("saturn", [], years(2000, 2010), real.search);
    const open = charts.D1.filter(({ windows }) => windows > 0).map(({ sign }) => sign);
    expect(locked).toBe(false);
    const [blocked] = charts.D1.flatMap((square) => square.blocked ?? []);
    expect(blocked).toEqual({ kind: "notInRange", visits: open });
  });
});

describe("BOARD-004 Rahu and Ketu are one piece", () => {
  it("are opposite in D1, D9 and D10", () => {
    for (let start = 0; start < FULL_CIRCLE_MAS; start += 1_200_000) {
      for (const chart of CHARTS) {
        const across = signIn(chart, wrapMas(start + 6 * SIGN_MAS));
        expect(across).toBe(opposite(signIn(chart, start as Mas)));
      }
    }
  });

  it("have the same squares, turned around, and Ketu's place is Rahu's", () => {
    const pieces = [piece("sun", "D1", 3)];
    const rahu = squaresFor("rahu", pieces, years(2000, 2012), real.search);
    const ketu = squaresFor("ketu", pieces, years(2000, 2012), real.search);
    for (const chart of CHARTS) {
      for (const at of SIGNS) {
        const [one, other] = [rahu.charts[chart][at - 1], ketu.charts[chart][opposite(at) - 1]];
        expect(other).toMatchObject({ windows: one?.windows, sign: opposite(at) });
        if (one?.blocked?.kind !== "notInRange") continue;
        const visits = one.blocked.visits.map(opposite).sort((a, b) => a - b);
        expect(other?.blocked).toEqual({ kind: "notInRange", visits });
      }
    }
    expect(wishesOf([piece("ketu", "D9", 2)])).toEqual(wishesOf([piece("rahu", "D9", 8)]));
  });

  it("a Ketu piece already on the board does not limit Rahu", () => {
    const with_ = squaresFor("rahu", [piece("ketu", "D1", 2)], years(2000, 2012), real.search);
    expect(with_.charts.D1).toEqual(
      squaresFor("rahu", [], years(2000, 2012), real.search).charts.D1,
    );
  });
});

describe("BOARD-005 planets that cannot change sign are locked", () => {
  it("is true only while one D1 sign lasts for all the time searched", () => {
    const lockedIn = (from: number, to: number): string[] => {
      const within = windowsOf([interval(utcMs(from), utcMs(to))]);
      return POINTS.filter((body) => squaresFor(body, [], within, real.search).locked);
    };
    const start = Date.UTC(2026, 0, 10);
    expect(lockedIn(start, start + 1)).toEqual([...POINTS]);
    const week = lockedIn(start, start + 7 * 86_400_000);
    expect(week).toEqual(expect.arrayContaining(["jupiter", "saturn", "rahu", "ketu"]));
    expect(week).not.toContain("moon");
    expect(week).not.toContain("lagnam");
    expect(lockedIn(Date.UTC(1950, 0, 1), Date.UTC(1990, 0, 1))).toEqual([]);
  });

  it("counts a change between two opening times", () => {
    // Open for an hour, then again 60 days later: the Sun is in another sign.
    const start = Date.UTC(2026, 0, 10);
    const within = windowsOf(
      [0, 60].map((day) => {
        const open = start + day * 86_400_000;
        return interval(utcMs(open), utcMs(open + 3_600_000));
      }),
    );
    expect(squaresFor("sun", [], within, real.search).locked).toBe(false);
  });
});

describe("BOARD-006 D1, D9 and D10 are linked", () => {
  it("a D1 sign leaves 9 signs in D9 and 10 in D10", () => {
    for (const at of SIGNS) {
      const { D1, D9, D10 } = linkedSigns(signIn, [{ chart: "D1", sign: at }]);
      expect([D1, D9.length, D10.length]).toEqual([[at], 9, 10]);
    }
  });

  it("signs in two charts leave exactly what some longitude can give", async () => {
    const anySign = fc.constantFrom(...SIGNS);
    await fc.assert(
      fc.property(anySign, anySign, anySign, (d1, d9, d10) => {
        const { D10 } = linkedSigns(signIn, [
          { chart: "D1", sign: d1 },
          { chart: "D9", sign: d9 },
        ]);
        // Every 0°00′01″ of that D1 sign.
        let possible = false;
        for (let at = (d1 - 1) * SIGN_MAS; at < d1 * SIGN_MAS; at += 1000) {
          const longitude = at as Mas;
          if (signIn("D9", longitude) === d9 && signIn("D10", longitude) === d10) possible = true;
        }
        expect(D10.includes(d10)).toBe(possible);
      }),
      { numRuns: 25, seed: SEED, endOnFailure: true },
    );
  });

  it("dims the rest on the board and says which chart decides", () => {
    const { charts } = squaresFor("moon", [piece("moon", "D1", 1)], years(1950, 1960), real.search);
    const dim = charts.D9.filter(({ blocked }) => blocked?.kind === "linkedChart");
    expect(dim.map(({ sign }) => sign)).toEqual([10, 11, 12]);
    expect(dim[0]?.blocked).toEqual({ kind: "linkedChart", charts: ["D1"] });
    expect(charts.D9.filter(({ windows }) => windows > 0)).toHaveLength(9);
  });
});

describe("BOARD-007 must, prefer and free", () => {
  it("only pieces that must hold take squares away", () => {
    const within = years(1950, 1960);
    const free = squaresFor("sun", [], within, real.search);
    const wished = [piece("mercury", "D1", 1, "prefer")];
    expect(squaresFor("sun", wished, within, real.search)).toEqual(free);
    const needed = [piece("mercury", "D1", 1)];
    expect(squaresFor("sun", needed, within, real.search)).not.toEqual(free);
  });

  it("become the filters and the preferences of a search", () => {
    const wishes = wishesOf([piece("sun", "D1", 1), piece("moon", "D9", 2, "prefer")]);
    expect(wishes).toEqual({
      must: [{ kind: "inSign", body: "sun", chart: "D1", signs: [1] }],
      prefer: [{ kind: "inSign", body: "moon", chart: "D9", signs: [2] }],
    });
  });
});

it("offers squares for every body", () => {
  for (const body of BODIES) {
    const { charts } = squaresFor(body, [], years(1950, 1951), real.search);
    for (const chart of CHARTS) expect(charts[chart].map(({ sign }) => sign)).toEqual(SIGNS);
  }
});
