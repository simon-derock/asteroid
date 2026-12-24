import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { syntheticSky } from "../../tests/support/synthetic-sky.ts";
import type { Sky } from "../ephemeris/sky.ts";
import { firstInstant, type UtcMs, utcMs } from "../units/instant.ts";
import { place } from "../units/place.ts";
import { firstZero } from "./first-zero.ts";
import { limbAt } from "./limbs.ts";
import { solarDayAt } from "./sunrise.ts";

describe("PAN-006 the fast search for a crossing", () => {
  it("gives the same millisecond as halving the range, for straight, bent and flat curves", async () => {
    await fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 1e8 }),
        fc.integer({ min: 0, max: 1e8 }),
        fc.double({ min: 0.2, max: 5, noNaN: true }),
        fc.double({ min: 0, max: 1, noNaN: true, maxExcluded: true }),
        (before, after, power, fraction) => {
          const value = (at: number) => {
            const x = at - fraction;
            return Math.sign(x) * Math.abs(x) ** power;
          };
          const [from, to] = [utcMs(-before), utcMs(after + 1)];
          const slow = firstInstant((at) => value(at) >= 0, from, to);
          expect(firstZero(value, from, to)).toBe(slow);
        },
      ),
      { numRuns: 1000 },
    );
  });

  it("refuses a range that does not contain the crossing", () => {
    const line = (at: UtcMs) => at;
    expect(() => firstZero(line, utcMs(0), utcMs(9))).toThrow(RangeError);
    expect(() => firstZero(line, utcMs(-9), utcMs(-1))).toThrow(RangeError);
  });
});

describe("PAN-006 the number of times the sky is asked", () => {
  function counted(): { sky: Sky; asked: () => number } {
    const sky = syntheticSky();
    let calls = 0;
    const exactSiderealLongitude: Sky["exactSiderealLongitude"] = (body, at) => {
      calls++;
      return sky.exactSiderealLongitude(body, at);
    };
    return { sky: { ...sky, exactSiderealLongitude }, asked: () => calls };
  }

  // Counted, not timed, because shared machines vary. The most seen in Chennai over a year was 92
  // for a Tamil day, and 48 for a limb. Halving the range alone needed 721 and 108.
  it("stays within 100 for a Tamil day and 50 for a limb", () => {
    for (let day = 0; day < 365; day++) {
      const at = utcMs(Date.UTC(2026, 0, 1 + day, 7));
      const forDay = counted();
      solarDayAt(forDay.sky, place(13.0827, 80.2707), at);
      expect(forDay.asked()).toBeLessThanOrEqual(100);
      const forLimb = counted();
      limbAt(forLimb.sky, "tithi", at);
      expect(forLimb.asked()).toBeLessThanOrEqual(50);
    }
  });
});
