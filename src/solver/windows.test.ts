import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { interval, type UtcMs, utcMs } from "../units/instant.ts";
import {
  atLeast,
  complement,
  covers,
  intersection,
  NO_WINDOWS,
  union,
  type Windows,
  windowsOf,
} from "./windows.ts";

const LAST = 40;
const POINTS = Array.from({ length: LAST + 1 }, (_, i) => utcMs(i));
const list = (...pairs: [number, number][]): Windows =>
  windowsOf(pairs.map(([start, end]) => interval(utcMs(start), utcMs(end))));

const anyWindows: fc.Arbitrary<Windows> = fc
  .array(fc.tuple(fc.nat({ max: LAST - 1 }), fc.integer({ min: 1, max: 9 })), { maxLength: 7 })
  .map((pairs) => list(...pairs.map(([s, n]): [number, number] => [s, Math.min(s + n, LAST)])));

/** Looks at every point one by one, and checks the order and the gaps. */
function expectPoints(windows: Windows, holds: (at: UtcMs) => boolean): void {
  const inside = (at: UtcMs) => windows.some(({ start, end }) => start <= at && at < end);
  expect(POINTS.filter(inside)).toEqual(POINTS.filter(holds));
  expect(POINTS.filter((at) => covers(windows, at))).toEqual(POINTS.filter(holds));
  const edges = windows.flatMap(({ start, end }) => [start, end]);
  expect(edges).toEqual([...new Set(edges)].sort((a, b) => a - b));
}

describe("SOLVE-001 lists of windows, compared point by point", () => {
  it("joins two lists, keeps what they share, and takes one from the other", async () => {
    await fc.assert(
      fc.property(anyWindows, anyWindows, (a, b) => {
        expectPoints(union(a, b), (at) => covers(a, at) || covers(b, at));
        expectPoints(intersection(a, b), (at) => covers(a, at) && covers(b, at));
        expectPoints(complement(b, a), (at) => covers(a, at) && !covers(b, at));
      }),
      { numRuns: 2000 },
    );
  });

  it("finds where at least k of n hold", async () => {
    await fc.assert(
      fc.property(
        fc.array(anyWindows, { maxLength: 5 }),
        fc.integer({ min: 1, max: 6 }),
        (lists, count) => {
          expectPoints(
            atLeast(count, lists),
            (at) => lists.filter((l) => covers(l, at)).length >= count,
          );
        },
      ),
      { numRuns: 2000 },
    );
  });
});

describe("half-open edges", () => {
  it("joins windows that touch and keeps a gap of one millisecond", () => {
    expect(list([5, 9], [0, 5])).toEqual([{ start: 0, end: 9 }]);
    expect(list([6, 9], [0, 5])).toHaveLength(2);
    expect(union(list([0, 5]), list([5, 9]))).toEqual([{ start: 0, end: 9 }]);
    expect(atLeast(1, [list([0, 5]), list([5, 9])])).toEqual([{ start: 0, end: 9 }]);
  });

  it("shares nothing between windows that only touch", () => {
    expect(intersection(list([0, 5]), list([5, 9]))).toEqual(NO_WINDOWS);
  });

  it("covers its start and not its end", () => {
    const one = list([3, 5]);
    expect([2, 3, 4, 5].map((at) => covers(one, utcMs(at)))).toEqual([false, true, true, false]);
  });
});
