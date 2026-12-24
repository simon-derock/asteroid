import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { Sky } from "../ephemeris/sky.ts";
import { FULL_CIRCLE_MAS } from "../units/angle.ts";
import { type UtcMs, utcMs } from "../units/instant.ts";
import { karanaNameOf, LIMB_KINDS, type LimbKind, limbAt, limbNumberAt, padaAt } from "./limbs.ts";
import { clockworkSky } from "./testing/clockwork-sky.ts";

const DAY = 86_400_000;
const START = utcMs(Date.UTC(2026, 2, 4));

// Both at 0° at START. The Moon gains 12° a day on the Sun, so a tithi lasts exactly 24 hours.
const even = clockworkSky({
  sun: { at: START, degrees: 0, perDay: 1 },
  moon: { at: START, degrees: 0, perDay: 13 },
});

/** Milliseconds in which an angle growing by `perDay` degrees covers `degrees`, rounded up. */
const msFor = (degrees: number, perDay: number): number =>
  Math.ceil((degrees / perDay) * DAY - 1e-3);

describe.each([
  { id: "PAN-002", limb: "tithi", count: 30, degrees: 12, perDay: 12 },
  { id: "PAN-003", limb: "nakshatra", count: 27, degrees: 40 / 3, perDay: 13 },
  { id: "PAN-004", limb: "yoga", count: 27, degrees: 40 / 3, perDay: 14 },
  { id: "PAN-005", limb: "karana", count: 60, degrees: 6, perDay: 12 },
] as const)("$id $limb", ({ id, limb, count, degrees, perDay }) => {
  it(`${id} ${limb} changes in the very millisecond of each border and starts again at 1`, () => {
    for (let part = 0; part <= count; part++) {
      const border = utcMs(START + msFor(part * degrees, perDay));
      const starting = (part % count) + 1;
      expect(limbNumberAt(even, limb, utcMs(border - 1))).toBe(part === 0 ? count : part);
      expect(limbNumberAt(even, limb, border)).toBe(starting);
      expect(limbNumberAt(even, limb, utcMs(border + 1))).toBe(starting);
    }
  });

  it(`${id} PAN-006 gives the exact start and end of the ${limb}`, () => {
    for (let part = 0; part < count; part++) {
      const start = START + msFor(part * degrees, perDay);
      const end = START + msFor((part + 1) * degrees, perDay);
      const expected = { limb, number: part + 1, start, end };
      expect(limbAt(even, limb, utcMs(start))).toEqual(expected);
      expect(limbAt(even, limb, utcMs(start + 1))).toEqual(expected);
      expect(limbAt(even, limb, utcMs(Math.floor((start + end) / 2)))).toEqual(expected);
      expect(limbAt(even, limb, utcMs(end - 1))).toEqual(expected);
    }
  });
});

describe("PAN-003 pada", () => {
  it("cuts each nakshatra into 4, with exact borders", () => {
    for (let part = 0; part < 108; part++) {
      const start = START + msFor((part * 10) / 3, 13);
      const end = START + msFor(((part + 1) * 10) / 3, 13);
      const expected = { nakshatra: Math.floor(part / 4) + 1, pada: (part % 4) + 1, start, end };
      expect(padaAt(even, utcMs(start))).toEqual(expected);
      expect(padaAt(even, utcMs(end - 1))).toEqual(expected);
    }
  });
});

describe("PAN-005 karana names", () => {
  const MOVING = ["bava", "balava", "kaulava", "taitila", "garaja", "vanija", "vishti"];
  const nameAt = (number: number) =>
    karanaNameOf(limbNumberAt(even, "karana", utcMs(START + (number - 1) * (DAY / 2))));

  it("starts with Kimstughna and ends with Shakuni, Chatushpada and Naga", () => {
    expect(nameAt(1)).toBe("kimstughna");
    expect([58, 59, 60].map(nameAt)).toEqual(["shakuni", "chatushpada", "naga"]);
  });

  it("repeats the seven moving karanas eight times from 2 to 57", () => {
    const names = Array.from({ length: 56 }, (_, i) => nameAt(i + 2));
    expect(names).toEqual(Array.from({ length: 8 }, () => MOVING).flat());
  });
});

describe("PAN-006 limbs with a Moon and Sun of any allowed speed", () => {
  const speeds = fc.record({
    moon: fc.double({ min: 11.76, max: 15.4, noNaN: true }),
    sun: fc.double({ min: 0.953, max: 1.02, noNaN: true }),
    moonStart: fc.double({ min: 0, max: 360, noNaN: true }),
    sunStart: fc.double({ min: 0, max: 360, noNaN: true }),
  });
  const skyOf = (s: { moon: number; sun: number; moonStart: number; sunStart: number }): Sky =>
    clockworkSky({
      sun: { at: START, degrees: s.sunStart, perDay: s.sun },
      moon: { at: START, degrees: s.moonStart, perDay: s.moon },
    });

  it.each(LIMB_KINDS)(
    "holds the %s from its start until just before its end",
    async (limb: LimbKind) => {
      await fc.assert(
        fc.property(speeds, fc.integer({ min: -40 * DAY, max: 40 * DAY }), (speed, offset) => {
          const sky = skyOf(speed);
          const now = utcMs(START + offset);
          const found = limbAt(sky, limb, now);
          const number = (ms: number) => limbNumberAt(sky, limb, ms as UtcMs);
          expect(found.start).toBeLessThanOrEqual(now);
          expect(found.end).toBeGreaterThan(now);
          expect(number(now)).toBe(found.number);
          expect(number(found.start)).toBe(found.number);
          expect(number(found.end - 1)).toBe(found.number);
          const count = { tithi: 30, nakshatra: 27, yoga: 27, karana: 60 }[limb];
          expect(number(found.end)).toBe((found.number % count) + 1);
          expect(number(found.start - 1)).toBe(((found.number - 2 + count) % count) + 1);
        }),
      );
    },
  );
});

it("PAN-002 PAN-004 agree with the formulas in the spec, to the rounding of one position", async () => {
  await fc.assert(
    fc.property(fc.integer({ min: 0, max: 20_000 * DAY }), (offset) => {
      const now = utcMs(Date.UTC(1950, 0, 1) + offset);
      const sun = even.siderealLongitude("sun", now);
      const moon = even.siderealLongitude("moon", now);
      const gap = (moon - sun + FULL_CIRCLE_MAS) % FULL_CIRCLE_MAS;
      const sum = (moon + sun) % FULL_CIRCLE_MAS;
      // Within 2 mas of a border, rounding two positions first can fall on the other side.
      fc.pre(gap % 21_600_000 > 2 && gap % 21_600_000 < 21_599_998);
      fc.pre(sum % 48_000_000 > 2 && sum % 48_000_000 < 47_999_998);
      expect(limbNumberAt(even, "tithi", now)).toBe(Math.floor(gap / 43_200_000) + 1);
      expect(limbNumberAt(even, "karana", now)).toBe(Math.floor(gap / 21_600_000) + 1);
      expect(limbNumberAt(even, "yoga", now)).toBe(Math.floor(sum / 48_000_000) + 1);
    }),
  );
});

it("PAN-006 refuses a limb whose end lies outside the sky's range", () => {
  const last = utcMs(even.range.end - 1);
  expect(() => limbAt(even, "tithi", last)).toThrow(RangeError);
});
