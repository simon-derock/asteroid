import { describe, expect, it } from "vitest";
import { syntheticSky } from "../../tests/support/synthetic-sky.ts";
import type { Sky } from "../ephemeris/sky.ts";
import { type UtcMs, utcMs } from "../units/instant.ts";
import { place } from "../units/place.ts";
import { limbsOfDay } from "./day-limbs.ts";
import { LIMB_KINDS, limbNumberAt } from "./limbs.ts";
import { type SolarDay, solarDayAt } from "./sunrise.ts";
import { clockworkSky } from "./testing/clockwork-sky.ts";

const HOUR = 3_600_000;
const NOON = utcMs(Date.UTC(2026, 2, 4, 12));
const equator = place(0, 0);

function dayAt(sky: Sky, at: UtcMs, where = equator): SolarDay {
  const found = solarDayAt(sky, where, at);
  if (found.kind === "noSunrise") throw new Error(`the Sun ${found.sun}`);
  return found;
}

const sun = { at: NOON, degrees: 0, perDay: 1 };
const { sunrise } = dayAt(clockworkSky({ sun }), NOON);

/** Tithi 1 starts `fromSunrise` ms after the sunrise of the day, and every tithi lasts `hours`. */
function tithisOf(fromSunrise: number, hours: number) {
  const gain = (12 * 24) / hours;
  const start = utcMs(sunrise + fromSunrise);
  const sunThen = ((start - NOON) / 86_400_000) * sun.perDay;
  const sky = clockworkSky({
    sun,
    moon: { at: start, degrees: sunThen, perDay: sun.perDay + gain },
  });
  return limbsOfDay(sky, equator, dayAt(sky, NOON)).tithi.map((t) => [t.number, t.sunrises]);
}

describe("PAN-006 tithis and the sunrises they cover", () => {
  it("counts a sunrise in the very millisecond in which the tithi starts", () => {
    // The tithi lasts from one sunrise to the next, give or take a millisecond.
    expect(tithisOf(-1000, 24)).toEqual([
      [1, 1],
      [2, 1],
    ]);
    expect(tithisOf(1000, 24)).toEqual([
      [30, 1],
      [1, 1],
    ]);
  });

  it("marks a tithi that covers two sunrises, on both of its days", () => {
    // 26 hours, from 1 hour before this sunrise until 1 hour after the next.
    expect(tithisOf(-HOUR, 26)).toEqual([[1, 2]]);
    // The same tithi seen on its second day: it began 25 hours before this sunrise.
    expect(tithisOf(-25 * HOUR, 26)).toEqual([
      [1, 2],
      [2, 1],
    ]);
  });

  it("marks a tithi that covers no sunrise", () => {
    // 21 hours, from 1 hour after this sunrise until 2 hours before the next.
    expect(tithisOf(HOUR, 21)).toEqual([
      [30, 1],
      [1, 0],
      [2, 1],
    ]);
  });

  it("tells apart a tithi that ends 1 s before and 1 s after the next sunrise", () => {
    const start = 2 * HOUR;
    const untilNext = 22;
    expect(tithisOf(start, untilNext - 1 / 3600)[1]).toEqual([1, 0]);
    expect(tithisOf(start, untilNext + 1 / 3600)[1]).toEqual([1, 1]);
  });
});

describe("PAN-006 all limbs of a day, compared with looking every minute", () => {
  const sky = syntheticSky();
  const STEP = 60_000;

  it.each(LIMB_KINDS)("lists every %s in order, for 60 days in a row", (limb) => {
    const counts = new Set<number>();
    let at = utcMs(Date.UTC(2031, 6, 1));
    for (let i = 0; i < 60; i++) {
      const day = dayAt(sky, at, place(13, 80));
      const found = limbsOfDay(sky, place(13, 80), day)[limb];

      const seen: number[] = [];
      for (let ms = day.sunrise as number; ms < day.nextSunrise; ms += STEP) {
        const number = limbNumberAt(sky, limb, utcMs(ms));
        if (seen.at(-1) !== number) seen.push(number);
      }
      expect(found.map((one) => one.number)).toEqual(seen);
      expect(found[0]?.start).toBeLessThanOrEqual(day.sunrise);
      expect(found.at(-1)?.end).toBeGreaterThanOrEqual(day.nextSunrise);
      found.forEach((one, index) => {
        if (index > 0) expect(one.start).toBe(found[index - 1]?.end);
        counts.add(one.sunrises);
      });
      at = day.nextSunrise;
    }
    // The synthetic Moon changes speed like the real one, so 60 days hold every case.
    if (limb === "tithi" || limb === "nakshatra") expect([...counts].sort()).toEqual([0, 1, 2]);
    if (limb === "karana") expect([...counts].sort()).toEqual([0, 1]);
  });
});
