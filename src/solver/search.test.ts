import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { syntheticSky } from "../../tests/support/synthetic-sky.ts";
import { type Condition, evaluate, type Moment } from "../rules/index.ts";
import type { Sign } from "../units/angle.ts";
import { type Interval, interval, type UtcMs, utcMs } from "../units/instant.ts";
import type { SearchSources } from "./readers.ts";
import { type Found, type Query, ranked, search, searchInSteps, type Wishes } from "./search.ts";
import {
  anyInstant,
  anyPicks,
  BOARDS,
  inShortSteps,
  LONG,
  PACE,
  piecesAt,
  SEED,
  type Stretch,
  stretchesOf,
} from "./testing/boards.ts";
import { fastSky, sourcesFor } from "./testing/fast-sky.ts";
import { append, covers, windowsOf } from "./windows.ts";

const DAY = 86_400_000;
const sky = syntheticSky();
const quick = sourcesFor(fastSky(sky, PACE), PACE);
const shortSteps = inShortSteps(quick);
const stretches = stretchesOf(quick, 12);
const real = sourcesFor(sky);

/** Judges every board at every millisecond, and reads the answer off the list. */
function lookEverywhere(query: Query, { range, moments }: Stretch): readonly Found[] {
  const scores = moments.map((moment, i) => {
    if (!covers(query.within, (range.start + i) as UtcMs)) return -1;
    const holds = (condition: Condition): boolean => evaluate(condition, moment).holds;
    return Math.max(
      ...query.boards.map(({ must, prefer }) =>
        must.every(holds) ? prefer.filter(holds).length : -1,
      ),
    );
  });
  const runs = (test: (score: number) => boolean, from: number, to: number): Interval[] => {
    const list: Interval[] = [];
    for (let i = from; i < to; i++) {
      const at = range.start + i;
      if (test(scores[i] as number)) append(list, at as UtcMs, (at + 1) as UtcMs);
    }
    return list;
  };
  return runs((score) => score >= 0, 0, scores.length).map((window) => {
    const from = window.start - range.start;
    const to = window.end - range.start;
    const preferred = Math.max(...scores.slice(from, to));
    const [best] = runs((score) => score === preferred, from, to);
    return { window, preferred, best: best as Interval };
  });
}

const anyQuery = fc
  .record({
    which: fc.nat({ max: stretches.length - 1 }),
    boards: fc.array(fc.tuple(anyInstant, anyPicks(4, 0), anyInstant, anyPicks(5, 0)), {
      minLength: 1,
      maxLength: 3,
    }),
    hours: fc.boolean(),
  })
  .map(({ which, boards, hours }) => {
    const { range, moments } = stretches[which] as Stretch;
    const piecesOf = (at: number, picks: readonly [number, number][]) =>
      piecesAt(moments[at] as Moment, picks);
    // Either the whole stretch, or 400 of every 864 ms, like opening hours.
    const within = hours
      ? windowsOf(
          [0, 1, 2].map((day) => {
            const start = range.start + day * 864;
            return interval(utcMs(start), utcMs(Math.min(start + 400, range.end)));
          }),
        )
      : windowsOf([range]);
    const query: Query = {
      within,
      boards: boards.map(([at, must, also, prefer]) => ({
        must: piecesOf(at, must),
        prefer: piecesOf(also, prefer),
      })),
    };
    return { query, stretch: stretches[which] as Stretch };
  });

describe("SOLVE-007 must filters and prefer only orders", () => {
  it(
    "gives the windows, the preferences met and the best part that a full look gives",
    LONG,
    async () => {
      await fc.assert(
        fc.property(anyQuery, ({ query, stretch }) => {
          const found = [...searchInSteps(query, quick.search)].flatMap((step) => step.found);
          expect(found).toEqual(lookEverywhere(query, stretch));
          expect(search(query, quick.search)).toEqual(ranked(found));
          const cut = [...searchInSteps(query, shortSteps)].flatMap((step) => step.found);
          expect(cut).toEqual(found);
        }),
        { numRuns: BOARDS, seed: SEED, endOnFailure: true },
      );
    },
  );

  it("finds the same windows whatever is preferred, with the best ones first", async () => {
    await fc.assert(
      fc.property(anyQuery, ({ query }) => {
        const found = search(query, quick.search);
        const plain = search(
          { ...query, boards: query.boards.map(({ must }) => ({ must, prefer: [] })) },
          quick.search,
        );
        const starts = (list: readonly Found[]) =>
          list.map(({ window }) => `${window.start}-${window.end}`).sort();
        expect(starts(found)).toEqual(starts(plain));
        for (const [i, { preferred, window }] of found.entries()) {
          const next = found[i + 1];
          if (next === undefined) continue;
          expect(preferred).toBeGreaterThanOrEqual(next.preferred);
          if (preferred === next.preferred) expect(window.start).toBeLessThan(next.window.start);
        }
      }),
      { numRuns: 200, seed: SEED, endOnFailure: true },
    );
  });
});

const year = (from: number, to = from + 1): Query["within"] =>
  windowsOf([interval(utcMs(Date.UTC(from, 0, 1)), utcMs(Date.UTC(to, 0, 1)))]);
const at = (body: "sun" | "moon" | "jupiter" | "saturn", sign: number): Condition => ({
  kind: "inSign",
  body,
  chart: "D1",
  signs: [sign as Sign],
});

describe("SOLVE-008 the same question gives the same answer", () => {
  const board: Wishes = { must: [at("sun", 4), at("moon", 7)], prefer: [at("jupiter", 1)] };

  it("twice in a row, and with a fresh index", () => {
    const query: Query = { boards: [board], within: year(1950, 1970) };
    const once = search(query, real.search);
    expect(once.length).toBeGreaterThan(10);
    expect(search(query, real.search)).toEqual(once);
    expect(search(query, sourcesFor(sky).search)).toEqual(once);
  });

  it("in whatever order the conditions and boards are listed", () => {
    const other: Wishes = { must: [at("saturn", 2)], prefer: [] };
    const within = year(1950, 1970);
    const turned: Wishes = { must: [...board.must].reverse(), prefer: board.prefer };
    expect(search({ boards: [other, turned], within }, real.search)).toEqual(
      search({ boards: [board, other], within }, real.search),
    );
  });
});

describe("a search in steps", () => {
  it("SOLVE-001 gives one window for a match that many steps cut through", () => {
    const query: Query = { boards: [{ must: [], prefer: [] }], within: year(1950, 1960) };
    const steps = [...searchInSteps(query, real.search)];
    expect(steps.length).toBeGreaterThan(50);
    expect(steps.flatMap((step) => step.found.map(({ window }) => window))).toEqual(query.within);
  });

  it("does no more work once the caller stops asking", () => {
    let looks = 0;
    const counted: SearchSources = {
      ...real.search,
      lagnamAt: (when) => {
        looks += 1;
        return (real.search.lagnamAt as NonNullable<SearchSources["lagnamAt"]>)(when);
      },
    };
    const rising: Condition = { kind: "inSign", body: "lagnam", chart: "D9", signs: [1 as Sign] };
    const query: Query = { boards: [{ must: [rising], prefer: [] }], within: year(1900, 2099) };
    const steps = searchInSteps(query, counted);
    const first = steps.next();
    expect(first.done).toBe(false);
    const until = looks;
    // Eight days of the Lagnam in D9, at some seven looks for each of 108 borders a day.
    expect(until).toBeLessThan(10_000);
    steps.return();
    expect(looks).toBe(until);
  });

  it("skips the time between opening hours", () => {
    const within = windowsOf(
      [0, 5000, 5001].map((day) => {
        const start = Date.UTC(1960, 0, 1) + day * DAY;
        return interval(utcMs(start), utcMs(start + DAY / 3));
      }),
    );
    const steps = [...searchInSteps({ boards: [{ must: [], prefer: [] }], within }, real.search)];
    expect(steps.flatMap((step) => step.found.map(({ window }) => window))).toEqual(within);
    expect(steps.length).toBeLessThanOrEqual(3);
  });

  it("finds nothing when there is no time to search", () => {
    const query: Query = { boards: [{ must: [], prefer: [] }], within: windowsOf([]) };
    expect(search(query, real.search)).toEqual([]);
  });
});
