import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { signIn } from "../rules/testing/stand-ins.ts";
import { DEGREE_MAS, SIGN_MAS, wrapMas } from "../units/angle.ts";
import { chartDivision } from "./sky-index.ts";
import { type Division, divisionOf, type Motion, type Stays, staysBetween } from "./stays.ts";
import { BOARDS, LONG, SEED } from "./testing/boards.ts";

/** What a point has at every single millisecond, one after the other. */
function scan(motion: Motion, division: Division, start: number, end: number): number[] {
  const values: number[] = [];
  for (let at = start; at < end; at++) {
    const longitude = wrapMas(motion.longitudeAt(at));
    const part = division.borders.findLastIndex((border) => border <= longitude);
    values.push(division.values.at(part) as number);
  }
  return values;
}

/** The same as `scan`, from the stays. */
function spread({ times, values, end }: Stays): number[] {
  return Array.from(times).flatMap((time, i) =>
    Array.from({ length: (times[i + 1] ?? end) - time }, () => values[i] as number),
  );
}

const D1 = chartDivision(signIn, "D1");
const anyDivision = fc.oneof(
  fc.constantFrom(D1, chartDivision(signIn, "D9"), chartDivision(signIn, "D10")),
  // Two uneven parts, as for the distance from the Sun.
  fc
    .uniqueArray(fc.integer({ min: 0, max: 1_295_999_999 }), { minLength: 2, maxLength: 4 })
    .map((borders) =>
      divisionOf(borders.sort((a, b) => a - b).map(wrapMas), (start) => (start % 7) % 3),
    ),
);

/**
 * A steady motion with a swing. It keeps the two promises of `Motion.step`: turns are at least a
 * quarter period apart, and it moves less than half a circle in a fifth of a period.
 */
const anyMotion: fc.Arbitrary<Motion> = fc
  .record({
    start: fc.double({ min: 0, max: 360, noNaN: true }),
    swing: fc.double({ min: 0.01, max: 36, noNaN: true }),
    period: fc.integer({ min: 200, max: 4000 }),
    phase: fc.double({ min: 0, max: 6.28, noNaN: true }),
    // The steady speed as a share of the fastest swing: below 0.7 it turns back, above 1 never.
    share: fc.oneof(
      fc.double({ min: -0.7, max: 0.7, noNaN: true }),
      fc.double({ min: 1.01, max: 3, noNaN: true }),
      fc.double({ min: -3, max: -1.01, noNaN: true }),
    ),
  })
  .map(({ start, swing, period, phase, share }) => {
    const rate = (2 * Math.PI) / period;
    const longitudeAt = (at: number): number =>
      (start + swing * (share * rate * at + Math.sin(rate * at + phase))) * DEGREE_MAS;
    return {
      longitudeAt,
      step: Math.floor(period / 5),
      driftAt: (at: number) => longitudeAt(at + 0.5) - longitudeAt(at - 0.5),
      // fast-check prints this when a property fails.
      [fc.toStringMethod]: () => JSON.stringify({ start, swing, period, phase, share }),
    };
  });

describe("SOLVE-003 no stay is missed, however short", () => {
  it("agrees with a look at every millisecond, for any motion and any division", LONG, async () => {
    await fc.assert(
      fc.property(anyMotion, anyDivision, fc.nat({ max: 5000 }), (motion, division, start) => {
        const found = spread(staysBetween(motion, division, start, start + 1500));
        const truth = scan(motion, division, start, start + 1500);
        expect(found.length).toBe(1500);
        expect(found.findIndex((value, i) => value !== truth[i])).toBe(-1);
      }),
      { numRuns: BOARDS, seed: SEED, endOnFailure: true },
    );
  });

  it("finds a visit of the single millisecond in which the body turns", () => {
    // Found by the random test above, seed 384042074. The turn at 1127 ms dips just below 324°.
    const longitudeAt = (at: number): number =>
      (360 - 1e-12 + 36 * Math.sin((2 * Math.PI * at) / 644)) * DEGREE_MAS;
    const motion: Motion = {
      longitudeAt,
      step: 128,
      driftAt: (at) => longitudeAt(at + 0.5) - longitudeAt(at - 0.5),
    };
    const division = chartDivision(signIn, "D10");
    const stays = staysBetween(motion, division, 1027, 1227);
    expect(spread(stays)).toEqual(scan(motion, division, 1027, 1227));
    expect(spread(stays).slice(99, 102)).toEqual([7, 6, 7]);
  });

  it.each([1, 3, 50, 1000, 60_000, 3_600_000])(
    "finds a visit of about %s ms at a turn, between two steps of eight days",
    (length) => {
      const DAY = 86_400_000;
      // Rises to just past 0°, stays `length` there, and goes back, as slowly as Saturn turns.
      // Near 0 a double is fine enough to describe a visit of 1 ms. Near 30° it is not.
      const bend = 5965 / DAY ** 2;
      const turn = 3.3 * DAY + 0.5;
      const top = bend * (length / 2) ** 2;
      const longitudeAt = (at: number): number => top - bend * (at - turn) ** 2;
      const motion: Motion = {
        longitudeAt,
        step: 8 * DAY,
        driftAt: (at) => longitudeAt(at + 600_000) - longitudeAt(at - 600_000),
      };
      const { times, values } = staysBetween(motion, D1, 0, 9 * DAY);
      expect(Array.from(values)).toEqual([12, 1, 12]);
      const [, entered, left] = times as unknown as [number, number, number];
      expect(Math.abs(left - entered - length)).toBeLessThanOrEqual(1);
      expect(longitudeAt(entered)).toBeGreaterThanOrEqual(0);
      expect(longitudeAt(entered - 1)).toBeLessThan(0);
      expect(longitudeAt(left)).toBeLessThan(0);
      expect(longitudeAt(left - 1)).toBeGreaterThanOrEqual(0);
    },
  );
});

describe("stays at the edges", () => {
  const still: Motion = { longitudeAt: () => SIGN_MAS, step: 10 };

  it("gives one stay when nothing moves, even for a single millisecond", () => {
    for (const end of [6, 7, 100]) {
      const { times, values } = staysBetween(still, D1, 5, end);
      expect([Array.from(times), Array.from(values)]).toEqual([[5], [2]]);
    }
  });

  it("starts the next stay on the border itself, going forward or backward", () => {
    const forward: Motion = { longitudeAt: (at) => SIGN_MAS - 10 + at, step: 7 };
    expect(Array.from(staysBetween(forward, D1, 0, 30).times)).toEqual([0, 10]);
    const backward: Motion = { longitudeAt: (at) => SIGN_MAS + 10 - at, step: 7 };
    expect(Array.from(staysBetween(backward, D1, 0, 30).times)).toEqual([0, 11]);
  });

  it("joins neighbouring D10 parts that share a sign", () => {
    // The last part of Mesham and the first of Rishabam are both Magaram.
    const motion: Motion = { longitudeAt: (at) => SIGN_MAS - 1000 + at, step: 500 };
    const { times, values } = staysBetween(motion, chartDivision(signIn, "D10"), 0, 5000);
    expect([Array.from(times), Array.from(values)]).toEqual([[0], [10]]);
  });
});
