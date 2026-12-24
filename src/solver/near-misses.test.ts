import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { syntheticSky } from "../../tests/support/synthetic-sky.ts";
import { type Condition, evaluate, type Moment } from "../rules/index.ts";
import { anyLeaf } from "../rules/testing/arbitrary.ts";
import type { House, Sign } from "../units/angle.ts";
import { interval, utcMs } from "../units/instant.ts";
import { type NearMiss, nearMisses } from "./near-misses.ts";
import type { SearchSources } from "./readers.ts";
import { type Query, search } from "./search.ts";
import { windowsWhere } from "./solve.ts";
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
import { covers, windowsOf } from "./windows.ts";

const sky = syntheticSky();
const quick = sourcesFor(fastSky(sky, PACE), PACE);
const shortSteps = inShortSteps(quick);
const stretches = stretchesOf(quick, 12);
const real = sourcesFor(sky);

/** The smallest sets in the way, from a look at every millisecond. */
function lookEverywhere(query: Query, { moments }: Stretch): readonly Omit<NearMiss, "changes">[] {
  const inTheWay = query.boards.map(({ must }) =>
    moments.map((moment) =>
      must.flatMap((condition, i) => (evaluate(condition, moment).holds ? [] : [i])),
    ),
  );
  const fewest = Math.min(...inTheWay.flat().map((set) => set.length));
  if (fewest === 0) return [];
  return inTheWay.flatMap((sets, board) => {
    const smallest = new Map(
      sets.filter((set) => set.length === fewest).map((set) => [set.join(), set]),
    );
    return [...smallest.values()].map((relax) => {
      const free = sets.map((set) => set.every((i) => relax.includes(i)));
      const windows = free.filter((is, i) => is && !free[i - 1]).length;
      return { board, relax, windows };
    });
  });
}

const byPlace = (a: Omit<NearMiss, "changes">, b: Omit<NearMiss, "changes">): number =>
  a.board - b.board || a.relax.join().localeCompare(b.relax.join());

describe("SOLVE-006 the smallest changes that give a match", () => {
  it("are the ones found by looking at every instant", LONG, async () => {
    let withoutMatch = 0;
    await fc.assert(
      fc.property(
        fc.nat({ max: stretches.length - 1 }),
        // Pieces from several instants seldom fit together, so most boards have no match.
        fc.array(
          fc.tuple(
            fc.array(fc.tuple(anyInstant, anyPicks(2)), { maxLength: 3 }),
            fc.array(anyLeaf, { maxLength: 2 }),
          ),
          { minLength: 1, maxLength: 2 },
        ),
        (which, drafts) => {
          const stretch = stretches[which] as Stretch;
          const boards = drafts.map(([groups, leaves]) => ({
            must: [
              ...groups.flatMap(([at, picks]) => piecesAt(stretch.moments[at] as Moment, picks)),
              ...leaves,
            ],
            prefer: [],
          }));
          const query: Query = { boards, within: windowsOf([stretch.range]) };
          const misses = nearMisses(query, quick.search);
          const found = misses.map(({ board, relax, windows }) => ({ board, relax, windows }));
          expect(found.sort(byPlace)).toEqual([...lookEverywhere(query, stretch)].sort(byPlace));
          expect(nearMisses(query, shortSteps)).toEqual(misses);
          expect(misses.length === 0).toBe(search(query, quick.search).length > 0);
          if (misses.length > 0) withoutMatch += 1;
          for (const miss of misses.slice(0, 2)) expectChanges(miss, query);
        },
      ),
      { numRuns: BOARDS / 2, seed: SEED, endOnFailure: true },
    );
    expect(withoutMatch).toBeGreaterThan(BOARDS / 8);
  });

  /** Tries every change one by one, as a user would. */
  function expectChanges({ board, relax, changes }: NearMiss, { boards, within }: Query): void {
    const must = boards[board]?.must as readonly Condition[];
    for (const { to, windows } of changes.slice(0, 5)) {
      const changed = must.map((condition, i) => to[relax.indexOf(i)] ?? condition);
      const all: Condition = { kind: "all", of: changed };
      expect(windowsWhere(all, within, quick.search)).toHaveLength(windows);
    }
    const [only] = relax;
    const piece = must[only as number];
    if (relax.length !== 1 || piece?.kind !== "inSign") return;
    const possible = Array.from({ length: 12 }, (_, i) => (i + 1) as Sign).filter((sign) => {
      const changed = must.map((c, i): Condition => (i === only ? { ...piece, signs: [sign] } : c));
      return windowsWhere({ kind: "all", of: changed }, within, quick.search).length > 0;
    });
    const offered = changes.map(({ to: [to] }) => to?.kind === "inSign" && to.signs[0]);
    expect(offered.sort((a, b) => Number(a) - Number(b))).toEqual(possible);
  }
});

const inSign = (body: "sun" | "moon", sign: number): Condition => ({
  kind: "inSign",
  body,
  chart: "D1",
  signs: [sign as Sign],
});
const year = windowsOf([interval(utcMs(Date.UTC(2026, 0, 1)), utcMs(Date.UTC(2027, 0, 1)))]);
const ask = (...must: Condition[]): Query => ({ boards: [{ must, prefer: [] }], within: year });

describe("near misses in the order they are offered", () => {
  it("puts the change with the most windows first", () => {
    const misses = nearMisses(
      ask(inSign("moon", 3), inSign("sun", 4), inSign("sun", 5)),
      real.search,
    );
    // One Sun has to go; the Moon passes the other in a month or so.
    expect(misses.map(({ relax }) => relax)).toEqual(
      [...misses].sort((a, b) => b.windows - a.windows).map(({ relax }) => relax),
    );
    for (const { changes } of misses) {
      const counts = changes.map(({ windows }) => windows);
      expect(counts).toEqual([...counts].sort((a, b) => b - a));
    }
  });

  it("offers a new value for a house and a limb as well", () => {
    const house: Condition = { kind: "inHouse", body: "sun", from: "moon", houses: [1 as House] };
    const tithi: Condition = { kind: "panchangam", limb: "tithi", oneOf: [15] };
    // At tithi 15 the Moon is just short of opposite the Sun, never in the same sign.
    const misses = nearMisses(ask(house, tithi), real.search);
    const kinds = misses.map(({ relax, changes }) => [relax, changes[0]?.to[0]?.kind]);
    expect(kinds).toContainEqual([[0], "inHouse"]);
    expect(kinds).toContainEqual([[1], "panchangam"]);
  });

  it("has nothing to say when there is a match, or no time to search", () => {
    expect(nearMisses(ask(inSign("sun", 4)), real.search)).toEqual([]);
    expect(nearMisses({ ...ask(inSign("sun", 4)), within: windowsOf([]) }, real.search)).toEqual(
      [],
    );
  });

  it("SOLVE-005 looks at the Lagnam only where few enough other conditions fail", () => {
    const asked: number[] = [];
    const watched: SearchSources = {
      ...real.search,
      lagnamAt: (at) => {
        asked.push(at);
        return (real.search.lagnamAt as NonNullable<SearchSources["lagnamAt"]>)(at);
      },
    };
    const rising: Condition = { kind: "inSign", body: "lagnam", chart: "D1", signs: [1 as Sign] };
    const near = [inSign("sun", 4), inSign("moon", 3)];
    // The Lagnam is in Mesham every day, so two Suns are the only thing in the way.
    const misses = nearMisses(ask(rising, ...near, inSign("sun", 5)), watched);
    expect(misses.map(({ relax }) => relax)).toContainEqual([3]);
    const either = windowsWhere(
      { kind: "any", of: [inSign("sun", 4), inSign("sun", 5), inSign("moon", 3)] },
      year,
      real.search,
    );
    expect(asked.length).toBeGreaterThan(0);
    // Months that are needed anyway are worked out in whole blocks of 16 days and then kept.
    const block = 16 * 86_400_000;
    const nearby = windowsOf(
      either.map(({ start, end }) => interval(utcMs(start - block), utcMs(end + block))),
    );
    expect(asked.filter((at) => !covers(nearby, utcMs(at)))).toEqual([]);
  });
});
