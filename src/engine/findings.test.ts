import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { JudgedCondition } from "../present/index.ts";
import {
  type ApprovedRule,
  type Condition,
  evaluate,
  momentAt,
  ownerFromNakshatra,
  type Trace,
} from "../rules/index.ts";
import { openIndex, sourcesAt } from "../solver/index.ts";
import type { Nakshatra } from "../units/angle.ts";
import { type Interval, interval, type UtcMs, utcMs } from "../units/instant.ts";
import { readZoneData } from "../units/zone-index.ts";
import type { Loaded } from "./data.ts";
import { findingsAt, findingsDuring, findingsWithin } from "./findings.ts";
import { siteOf } from "./site.ts";
import { sky } from "./testing/boards.ts";
import { CHENNAI, REAL_DATA } from "./testing/real-data.ts";
import { approved, INVENTED_RULE } from "./testing/rules.ts";

// What is said about a window is compared with a plain look at a hundred moments of it.

const index = openIndex(sky);
const zones = readZoneData(REAL_DATA.zones);
const site = siteOf(zones, CHENNAI);
const owner = ownerFromNakshatra(8 as Nakshatra);
const sources = sourcesAt(index, site, owner);

const upTo = (last: number) => Array.from({ length: last }, (_, i) => i + 1);
const SIGNS = upTo(12);

/** Wide conditions of every kind, so that what is seen changes while they go on holding. */
const LEAVES = [
  { kind: "inSign", body: "moon", chart: "D9", signs: SIGNS },
  { kind: "inSign", body: "lagnam", chart: "D1", signs: upTo(9) },
  { kind: "inHouse", body: "moon", from: "lagnam", houses: SIGNS },
  { kind: "inHouse", body: "moon", from: "birthMoon", houses: upTo(8) },
  { kind: "starCount", oneOf: upTo(27) },
  { kind: "tamilDate", month: 9, days: upTo(30) },
  { kind: "tamilDate", month: 10, days: upTo(30) },
  { kind: "panchangam", limb: "tithi", oneOf: upTo(30) },
  { kind: "panchangam", limb: "nakshatra", oneOf: upTo(20) },
  { kind: "panchangam", limb: "vaaram", oneOf: [2, 3, 4, 5, 6] },
  { kind: "together", bodies: ["sun", "mercury"] },
  { kind: "together", bodies: ["moon", { lordOf: 1 }] },
  { kind: "dignity", body: "moon", oneOf: ["own", "exalted", "debilitated"] },
  { kind: "dignity", body: { lordOf: 1 }, oneOf: ["own", "exalted", "debilitated"] },
  { kind: "ownsHouse", body: "mars", houses: SIGNS },
  { kind: "ownsHouse", body: "moon", houses: upTo(6) },
  { kind: "inHouse", body: { lordOf: 9 }, from: "lagnam", houses: SIGNS },
  { kind: "aspects", from: "saturn", to: "moon" },
  { kind: "clearOfSun", body: "mars" },
  { kind: "dayPart", oneOf: [2, 3, 4, 5] },
] as unknown as readonly Condition[];

const aLeaf = fc.constantFrom(...LEAVES);
const aCondition: fc.Arbitrary<Condition> = fc.oneof(
  { weight: 3, arbitrary: aLeaf },
  fc.array(aLeaf, { minLength: 2, maxLength: 3 }).map((of): Condition => ({ kind: "all", of })),
  fc.array(aLeaf, { minLength: 2, maxLength: 3 }).map((of): Condition => ({ kind: "any", of })),
  aLeaf.map((of): Condition => ({ kind: "not", of })),
);

const [FROM, TO] = [Date.UTC(2026, 11, 1), Date.UTC(2027, 2, 1)];
const MINUTE = 60_000;
const aWindow = (longest: number): fc.Arbitrary<Interval> =>
  fc
    .tuple(fc.integer({ min: FROM, max: TO }), fc.integer({ min: 5, max: longest }))
    .map(([start, minutes]) => interval(utcMs(start), utcMs(start + minutes * MINUTE)));

const ruleOf = (when: Condition): ApprovedRule =>
  approved({ ...INVENTED_RULE, when }) as unknown as ApprovedRule;
const loadedWith = (when: Condition): Loaded => ({
  index,
  zones,
  rules: [ruleOf(when)],
  now: () => utcMs(FROM),
});

function momentsOf({ start, end }: Interval): readonly UtcMs[] {
  return Array.from({ length: 101 }, (_, i) =>
    utcMs(Math.floor(start + ((end - 1 - start) * i) / 100)),
  );
}

function leavesIn<T extends { readonly of: readonly T[] }>(trace: T): readonly T[] {
  return trace.of.length === 0 ? [trace] : trace.of.flatMap(leavesIn);
}

/** What the reason for a leaf names, beside the condition itself. */
function named({ condition, values, lords }: Trace): string {
  const seen = () => {
    switch (values.kind) {
      case "inSign":
        return values.sign;
      case "inHouse":
        return values.house;
      case "aspects":
      case "clearOfSun":
      case "dayPart":
        return "";
      default:
        return values;
    }
  };
  return JSON.stringify([condition, seen(), lords]);
}

/** For every leaf, whether it holds all the time with one and the same reason. */
function lastingLeaves(when: Condition, window: Interval): readonly boolean[] {
  const looks = momentsOf(window).map((at) => leavesIn(evaluate(when, momentAt(sources, at))));
  const [first = []] = looks;
  return first.map((leaf, i) =>
    looks.every((look) => {
      const now = look[i];
      return now?.holds === true && named(now) === named(leaf);
    }),
  );
}

const holdsAllTheTime = (when: Condition, window: Interval): boolean =>
  momentsOf(window).every((at) => evaluate(when, momentAt(sources, at)).holds);

/** The trace of a rule, without the frame that is put around it. */
function insideOf(trace: JudgedCondition): JudgedCondition {
  const { of, ...frame } = trace;
  expect(frame).toEqual({ condition: { kind: "all" }, values: { kind: "parts" }, holds: true });
  expect(of).toHaveLength(1);
  return of[0] as JudgedCondition;
}

const during = (when: Condition, window: Interval) =>
  findingsDuring(loadedWith(when), window, "yoga", sources);

describe("POS-003 what is said about a whole window", () => {
  it("names a rule exactly when it holds all the time", async () => {
    let [named, left] = [0, 0];
    await fc.assert(
      fc.property(aCondition, aWindow(1500), (when, window) => {
        const found = during(when, window);
        const holds = holdsAllTheTime(when, window);
        expect(found).toHaveLength(holds ? 1 : 0);
        if (holds) named++;
        else left++;
      }),
      { numRuns: 400 },
    );
    expect(Math.min(named, left)).toBeGreaterThan(50);
  });

  it.each(LEAVES.map((when) => [JSON.stringify(when), when] as const))(
    "gives only the reasons that stay the same: %s",
    async (_, when) => {
      // Beside a rule that always holds, the leaf may come, go and change as it likes.
      const anyStar: Condition = { kind: "panchangam", limb: "nakshatra", oneOf: upTo(27) };
      const rule: Condition = { kind: "any", of: [when, anyStar] };
      await fc.assert(
        fc.property(aWindow(1500), (window) => {
          const [finding] = during(rule, window);
          if (finding?.kind !== "rule") return;
          const inside = insideOf(finding.trace);
          const said = leavesIn(inside);
          expect(said.map(({ holds }) => holds)).toEqual(lastingLeaves(rule, window));
          const seen = leavesIn(evaluate(rule, momentAt(sources, window.start)));
          for (const [i, leaf] of said.entries()) {
            expect({ ...leaf, holds: seen[i]?.holds }).toEqual(seen[i]);
          }
        }),
        { numRuns: 40 },
      );
    },
  );

  it("finds every stretch of a longer time, each with its own reasons", async () => {
    let found = 0;
    await fc.assert(
      fc.property(aCondition, aWindow(4000), (when, long) => {
        const parts = findingsWithin(loadedWith(when), long, "yoga", sources);
        found += parts.length;
        for (const { start, end, value } of parts) {
          expect(during(when, interval(start, end))).toEqual([value]);
        }
        const inPart = (at: UtcMs) => parts.some(({ start, end }) => start <= at && at < end);
        for (const at of momentsOf(long)) {
          expect(inPart(at)).toBe(evaluate(when, momentAt(sources, at)).holds);
        }
      }),
      { numRuns: 60 },
    );
    expect(found).toBeGreaterThan(30);
  });
});

describe("the rules that are judged", () => {
  const always = LEAVES[7] as Condition;
  const start = utcMs(FROM);
  const window = interval(start, utcMs(FROM + MINUTE));

  it("hands every rule to the door with its trace, also one that does not hold", () => {
    for (const when of [always, { kind: "not", of: always } satisfies Condition]) {
      const loaded = loadedWith(when);
      const trace = evaluate(when, momentAt(sources, start));
      expect(findingsAt(loaded, site, start)).toEqual([
        { kind: "rule", ...loaded.rules[0], trace },
      ]);
    }
  });

  it("keeps the rules for a birth apart from those for an opening", () => {
    const loaded = loadedWith(always);
    expect(findingsDuring(loaded, window, "yoga", sources)).toHaveLength(1);
    expect(findingsDuring(loaded, window, "opening", sources)).toEqual([]);
    expect(findingsWithin(loaded, window, "opening", sources)).toEqual([]);
  });

  it("leaves out a rule about the owner while nobody has named the owner", () => {
    const loaded = loadedWith(LEAVES[4] as Condition);
    expect(findingsDuring(loaded, window, "yoga", sources)).toHaveLength(1);
    expect(findingsDuring(loaded, window, "yoga", sourcesAt(index, site))).toEqual([]);
  });
});
