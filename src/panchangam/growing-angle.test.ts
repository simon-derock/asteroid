import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { SIGN_MAS } from "../units/angle.ts";
import { interval, utcMs } from "../units/instant.ts";
import { type GrowingAngle, partAt, partsDuring } from "./growing-angle.ts";
import { clockworkSky } from "./testing/clockwork-sky.ts";

const DAY = 86_400_000;
const START = utcMs(Date.UTC(2026, 2, 4));
const sunSign: GrowingAngle = {
  exactAt: (sky, at) => sky.exactSiderealLongitude("sun", at),
  partMas: SIGN_MAS,
  slowest: 0.9,
  fastest: 1.1,
};

describe("PAN-006 the search for a border", () => {
  // The Sun needs 24 ms for 1 mas, so rounding the angle is worth many milliseconds here.
  const sky = clockworkSky({ sun: { at: START, degrees: 0, perDay: 1 } });

  it("finds it from every millisecond close to it", () => {
    for (let ms = -60; ms <= 60; ms++) {
      const found = partAt(sky, sunSign, utcMs(START + ms));
      expect(found).toEqual({
        index: ms < 0 ? 11 : 0,
        start: ms < 0 ? START - 30 * DAY : START,
        end: ms < 0 ? START : START + 30 * DAY,
      });
    }
  });

  it("throws rather than answer when the angle is faster or slower than its limits", () => {
    const middle = utcMs(START + 10 * DAY);
    expect(() => partAt(sky, { ...sunSign, slowest: 1.2, fastest: 1.4 }, middle)).toThrow(
      RangeError,
    );
    expect(() => partAt(sky, { ...sunSign, slowest: 0.6, fastest: 0.8 }, middle)).toThrow(
      RangeError,
    );
  });
});

describe("PAN-006 the parts during an interval", () => {
  const sky = clockworkSky({ sun: { at: START, degrees: 0, perDay: 1 } });
  const month = (n: number) => utcMs(START + n * 30 * DAY);

  it("includes the part that ends 1 ms after the start and the one that begins 1 ms before the end", () => {
    const parts = partsDuring(sky, sunSign, interval(utcMs(month(1) - 1), utcMs(month(3) + 1)));
    expect(parts.map((part) => part.index)).toEqual([0, 1, 2, 3]);
  });

  it("leaves out the part that ends at the start and the one that begins at the end", () => {
    const parts = partsDuring(sky, sunSign, interval(month(1), month(3)));
    expect(parts.map((part) => part.index)).toEqual([1, 2]);
  });

  it("goes from the last part to the first without a gap", async () => {
    await fc.assert(
      fc.property(
        fc.integer({ min: -900, max: 900 }),
        fc.integer({ min: 1, max: 400 }),
        (from, days) => {
          const during = interval(utcMs(START + from * DAY), utcMs(START + (from + days) * DAY));
          const parts = partsDuring(sky, sunSign, during);
          parts.forEach((part, i) => {
            expect(part).toEqual(partAt(sky, sunSign, part.start));
            if (i > 0) expect(part.start).toBe(parts[i - 1]?.end);
          });
          expect(parts[0]?.start).toBeLessThanOrEqual(during.start);
          expect(parts.at(-1)?.end).toBeGreaterThanOrEqual(during.end);
        },
      ),
    );
  });
});
