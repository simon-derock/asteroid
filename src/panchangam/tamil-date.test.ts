import { describe, expect, it } from "vitest";
import { syntheticSky } from "../../tests/support/synthetic-sky.ts";
import type { Sky } from "../ephemeris/sky.ts";
import { signOf } from "../units/angle.ts";
import { type UtcMs, utcMs } from "../units/instant.ts";
import { type Place, place } from "../units/place.ts";
import { type SolarDay, solarDayAt } from "./sunrise.ts";
import { type TamilDate, tamilDateOf } from "./tamil-date.ts";
import { clockworkSky } from "./testing/clockwork-sky.ts";

const SECOND = 1000;
const DAY = 86_400_000;
const equator = place(0, 0);
const at = (iso: string): UtcMs => utcMs(Date.parse(iso));

function dayAt(sky: Sky, instant: UtcMs, where: Place = equator): SolarDay {
  const found = solarDayAt(sky, where, instant);
  if (found.kind === "noSunrise") throw new Error(`the Sun ${found.sun}`);
  return found;
}

function dateAt(sky: Sky, instant: UtcMs, where: Place = equator): TamilDate {
  const found = tamilDateOf(sky, where, dayAt(sky, instant, where));
  if (found.kind === "noSunrise") throw new Error(`the Sun ${found.sun}`);
  return found;
}

/** A Sun that enters Magaram, the tenth sign, at a given instant. */
const enteringMagaram = (entry: UtcMs) =>
  clockworkSky({ sun: { at: entry, degrees: 270, perDay: 1 } });

// At the equator the Sun rises at 05:56:40.586 UTC and sets at 18:03:19.414 UTC every day.
const { sunset } = dayAt(enteringMagaram(at("2026-03-04T12:00:00Z")), at("2026-03-04T12:00:00Z"));
const [MARGAZHI, THAI] = [9, 10];

/** The Tamil date at noon on 3, 4 and 5 March, as [month, day]. */
function datesAround(entry: UtcMs): number[][] {
  const sky = enteringMagaram(entry);
  return ["2026-03-03", "2026-03-04", "2026-03-05"].map((date) => {
    const found = dateAt(sky, at(`${date}T12:00:00Z`));
    return [found.month, found.day];
  });
}

describe("PAN-008 the month starts on the first Tamil day whose sunset finds the new sign", () => {
  it.each([
    ["1 s before sunset", utcMs(sunset - SECOND)],
    ["1 ms before sunset", utcMs(sunset - 1)],
    ["at sunset", sunset],
    ["at noon", at("2026-03-04T12:00:00Z")],
    ["between midnight and sunrise", at("2026-03-04T03:00:00Z")],
    ["just after the sunset of the day before", utcMs(sunset - DAY + SECOND)],
  ])("starts it the same day when the Sun enters %s", (_, entry) => {
    const [before, on, after] = datesAround(entry);
    expect(before?.[0]).toBe(MARGAZHI);
    expect(before?.[1]).toBeGreaterThanOrEqual(29);
    expect(on).toEqual([THAI, 1]);
    expect(after).toEqual([THAI, 2]);
  });

  it.each([
    ["1 ms after sunset", utcMs(sunset + 1)],
    ["1 s after sunset", utcMs(sunset + SECOND)],
    ["before midnight", at("2026-03-04T23:00:00Z")],
  ])("starts it the next day when the Sun enters %s", (_, entry) => {
    const [before, on, after] = datesAround(entry);
    expect(on?.[0]).toBe(MARGAZHI);
    expect(on?.[1]).toBe((before?.[1] ?? 0) + 1);
    expect(after).toEqual([THAI, 1]);
  });

  it("keeps the old date until sunrise, even after the Sun has entered the sign", () => {
    const sky = enteringMagaram(at("2026-03-04T03:00:00Z"));
    expect(dateAt(sky, at("2026-03-04T04:00:00Z")).month).toBe(MARGAZHI);
    expect(dateAt(sky, at("2026-03-04T05:56:40Z")).month).toBe(MARGAZHI);
    expect(dateAt(sky, at("2026-03-04T05:56:41Z"))).toMatchObject({ month: THAI, day: 1 });
  });

  it("already gives the new month at sunrise when the Sun enters later that day", () => {
    const sky = enteringMagaram(at("2026-03-04T17:00:00Z"));
    expect(dateAt(sky, at("2026-03-04T06:00:00Z"))).toMatchObject({ month: THAI, day: 1 });
  });

  it("goes from Panguni, the twelfth month, to Chithirai, the first", () => {
    const sky = clockworkSky({ sun: { at: at("2026-03-04T12:00:00Z"), degrees: 0, perDay: 1 } });
    expect(dateAt(sky, at("2026-03-03T12:00:00Z")).month).toBe(12);
    expect(dateAt(sky, at("2026-03-04T12:00:00Z"))).toMatchObject({ month: 1, day: 1 });
  });
});

describe("PAN-008 a sign change within 60 seconds of sunset", () => {
  const MINUTE = 60 * SECOND;
  /**
   * What is noted at noon on 3, 4, 5 and 20 March. This Sun is a little faster than 1° a day.
   * Otherwise it would have entered the sign before exactly 30 days earlier, at sunset as well.
   */
  const notedAround = (entry: UtcMs) => {
    const sky = clockworkSky({ sun: { at: entry, degrees: 270, perDay: 1.01 } });
    return ["2026-03-03", "2026-03-04", "2026-03-05", "2026-03-20"].map(
      (date) => dateAt(sky, at(`${date}T12:00:00Z`)).closeStarts,
    );
  };
  const later = [{ month: THAI, couldBegin: "later" }];
  const earlier = [{ month: THAI, couldBegin: "earlier" }];

  it("notes that the month could begin a day later when the Sun enters just before sunset", () => {
    for (const before of [MINUTE, 1, 0]) {
      expect(notedAround(utcMs(sunset - before))).toEqual([[], later, later, later]);
    }
  });

  it("notes that it could begin a day earlier when the Sun enters just after sunset", () => {
    // The 4th is then the last day of Margazhi, and could be the first of Thai.
    for (const after of [1, MINUTE]) {
      expect(notedAround(utcMs(sunset + after))).toEqual([[], earlier, earlier, earlier]);
    }
  });

  it("notes nothing 1 ms further away", () => {
    for (const offset of [-MINUTE - 1, MINUTE + 1]) {
      expect(notedAround(utcMs(sunset + offset))).toEqual([[], [], [], []]);
    }
  });
});

describe("PAN-008 compared with counting the days one by one", () => {
  it.each([
    ["Chennai's latitude", place(13.0827, 80.2707)],
    ["60° north", place(60, 25)],
    ["45° south", place(-45, 170)],
  ])("agrees at %s for two years", (_, where) => {
    const sky = syntheticSky();
    let day = dayAt(sky, at("2030-01-01T12:00:00Z"), where);
    let month = 0;
    let count = 0;
    const lengths: number[] = [];
    for (let i = 0; i < 730; i++) {
      const sign = signOf(sky.siderealLongitude("sun", day.sunset));
      if (month !== 0 && sign !== month) {
        if (count > 0) lengths.push(count);
        count = 1;
      } else if (count > 0) {
        count++;
      }
      month = sign;
      // Counting can only start once the first new month has been seen.
      if (count > 0) expect(tamilDateOf(sky, where, day)).toMatchObject({ month, day: count });
      else expect(tamilDateOf(sky, where, day)).toMatchObject({ month });
      day = dayAt(sky, day.nextSunrise, where);
    }
    expect(lengths.length).toBeGreaterThanOrEqual(23);
    expect(Math.min(...lengths)).toBeGreaterThanOrEqual(29);
    expect(Math.max(...lengths)).toBeLessThanOrEqual(32);
  });
});

it("PAN-008 has no date when the Sun did not set around the start of the month", () => {
  // At 69° north the Sun stays up for weeks around its highest point, here on 1 May.
  const sky = clockworkSky({
    sun: { at: at("2026-05-01T00:00:00Z"), degrees: 90, perDay: 1 },
    obliquity: 23.44,
  });
  const north = place(69, 0);
  let instant = at("2026-05-01T12:00:00Z");
  while (solarDayAt(sky, north, instant).kind === "noSunrise") instant = utcMs(instant + DAY);
  expect(tamilDateOf(sky, north, dayAt(sky, instant, north))).toEqual({
    kind: "noSunrise",
    sun: "staysUp",
  });
});

it("PAN-008 looks no further ahead than the next sunrise, so a sky's last days have dates", () => {
  const sky = clockworkSky({ sun: { at: at("2100-01-30T12:00:00Z"), degrees: 300, perDay: 1 } });
  expect(sky.range.end).toBe(at("2100-02-20T00:00:00Z"));
  expect(dateAt(sky, at("2100-02-18T12:00:00Z"))).toMatchObject({ month: 11, day: 20 });
});
