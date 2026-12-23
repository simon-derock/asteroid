import { describe, expect, it } from "vitest";
import { type UtcMs, utcMs } from "../units/instant.ts";
import { place } from "../units/place.ts";
import { daysAt } from "./days-shown.ts";
import type { NoSunrise } from "./sunrise.ts";
import type { DatedTamilDay } from "./tamil-date.ts";
import type { Vaaram } from "./tamil-day.ts";
import { clockworkSky } from "./testing/clockwork-sky.ts";

const MINUTE = 60_000;
const HOUR = 3_600_000;
const [TUESDAY, WEDNESDAY, THURSDAY] = [3, 4, 5];
const at = (iso: string): UtcMs => utcMs(Date.parse(iso));

function dated(found: DatedTamilDay | NoSunrise | undefined): DatedTamilDay {
  if (found?.kind !== "day") throw new Error("no Tamil day");
  return found;
}

// Longitude 82.5 east with a clock 5.5 hours ahead: the Sun rises at 05:56:40 local time. It
// enters Magaram at noon on Wednesday 4 March 2026, so that day is the first of Thai.
const india = place(0, 82.5);
const clock = () => 5.5 * HOUR;
const sky = clockworkSky({
  sun: { at: at("2026-03-04T12:00:00+05:30"), degrees: 270, perDay: 1 },
});
const shownAt = (instant: UtcMs) => daysAt(sky, india, clock, instant);
const { sunrise } = dated(shownAt(at("2026-03-04T12:00:00+05:30")).tamil);

describe("TIME-005 the calendar day and the Tamil day", () => {
  it("differ from midnight to sunrise, in weekday and in date", () => {
    const shown = shownAt(at("2026-03-04T05:00:00+05:30"));
    expect(shown.calendarWeekday).toBe(WEDNESDAY);
    expect(dated(shown.tamil).vaaram).toBe(TUESDAY);
    expect(dated(shown.tamil).date).toMatchObject({ month: 9 });
    expect(shown.differ).toBe(true);
  });

  it("agree from sunrise to midnight", () => {
    for (const time of ["06:00:00", "12:00:00", "23:59:59"]) {
      const shown = shownAt(at(`2026-03-04T${time}+05:30`));
      expect(shown.calendarWeekday).toBe(WEDNESDAY);
      expect(dated(shown.tamil).vaaram).toBe(WEDNESDAY);
      expect(dated(shown.tamil).date).toMatchObject({ month: 10, day: 1 });
      expect(shown.differ).toBe(false);
    }
  });

  it("change over at midnight and at sunrise, to the millisecond", () => {
    const midnight = at("2026-03-05T00:00:00+05:30");
    expect(shownAt(utcMs(midnight - 1))).toMatchObject({
      calendarWeekday: WEDNESDAY,
      differ: false,
    });
    expect(shownAt(midnight)).toMatchObject({ calendarWeekday: THURSDAY, differ: true });
    expect(shownAt(utcMs(sunrise - 1)).differ).toBe(true);
    expect(shownAt(sunrise).differ).toBe(false);
  });

  it("have types of their own, so one does not compile in place of the other", () => {
    // @ts-expect-error: the weekday of a date is not the weekday of a Tamil day.
    const wrong: Vaaram = shownAt(sunrise).calendarWeekday;
    expect(wrong).toBe(WEDNESDAY);
  });
});

describe("TIME-006 close to sunrise", () => {
  /** The other possible weekday when the clock is `offset` ms from Wednesday's sunrise. */
  function otherWeekday(latitude: number, offset: number): number | null {
    const where = place(latitude, 82.5);
    const noon = daysAt(sky, where, clock, at("2026-03-04T12:00:00+05:30"));
    const rise = dated(noon.tamil).sunrise;
    const { nearSunrise } = daysAt(sky, where, clock, utcMs(rise + offset));
    if (nearSunrise === null) return null;
    expect(nearSunrise.sunrise).toBe(rise);
    return dated(nearSunrise.otherDay).vaaram;
  }

  it.each([
    [0, 5],
    [40, 5],
    [-40, 5],
    [40.001, 12],
    [-40.001, 12],
    [60, 12],
  ])("at latitude %s it means within %s minutes, both ends included", (latitude, minutes) => {
    const close = minutes * MINUTE;
    expect(otherWeekday(latitude, -close - 1)).toBeNull();
    expect(otherWeekday(latitude, -close)).toBe(WEDNESDAY);
    expect(otherWeekday(latitude, -1)).toBe(WEDNESDAY);
    expect(otherWeekday(latitude, 0)).toBe(TUESDAY);
    expect(otherWeekday(latitude, close)).toBe(TUESDAY);
    expect(otherWeekday(latitude, close + 1)).toBeNull();
  });

  it("gives the date of the other day too", () => {
    const { tamil, nearSunrise } = shownAt(utcMs(sunrise - 1));
    expect(dated(tamil).date).toMatchObject({ month: 9 });
    expect(dated(nearSunrise?.otherDay).date).toMatchObject({ month: 10, day: 1 });
  });
});

describe("TIME-005 TIME-006 near the poles", () => {
  it("shows the calendar day alone where the Sun does not rise", () => {
    const north = clockworkSky({
      sun: { at: at("2026-03-04T00:00:00Z"), degrees: 90, perDay: 0 },
      obliquity: 20,
    });
    expect(daysAt(north, place(80, 0), () => 0, at("2026-03-04T12:00:00Z"))).toEqual({
      calendarWeekday: WEDNESDAY,
      tamil: { kind: "noSunrise", sun: "staysUp" },
      differ: false,
      nearSunrise: null,
    });
  });
});
