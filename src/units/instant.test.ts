import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { firstInstant, interval, utcMs } from "./instant.ts";

describe("NUM-003 instants", () => {
  it("refuses fractions of a millisecond", () => {
    expect(() => utcMs(0.5)).toThrow(RangeError);
  });

  it("refuses an empty or backward interval", () => {
    expect(() => interval(utcMs(5), utcMs(5))).toThrow(RangeError);
    expect(() => interval(utcMs(6), utcMs(5))).toThrow(RangeError);
  });

  it("finds the exact first millisecond of a change", async () => {
    await fc.assert(
      fc.property(
        fc.integer({ min: -4e12, max: 4e12 }),
        fc.integer({ min: 1, max: 1e10 }),
        fc.integer({ min: 0, max: 1e10 }),
        (change, before, after) => {
          const found = firstInstant(
            (at) => at >= change,
            utcMs(change - before),
            utcMs(change + after),
          );
          expect(found).toBe(change);
        },
      ),
    );
  });

  it("refuses a range that does not contain the change", () => {
    expect(() => firstInstant(() => true, utcMs(0), utcMs(9))).toThrow(RangeError);
    expect(() => firstInstant(() => false, utcMs(0), utcMs(9))).toThrow(RangeError);
  });
});
