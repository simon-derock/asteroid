import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { type UtcMs, utcMs } from "../units/instant.ts";
import { place } from "../units/place.ts";
import type { NoSunrise } from "./sunrise.ts";
import { type LocalClock, type TamilDay, tamilDayAt } from "./tamil-day.ts";
import { clockworkSky } from "./testing/clockwork-sky.ts";

const HOUR = 3_600_000;
const [MONDAY, TUESDAY, WEDNESDAY, THURSDAY] = [2, 3, 4, 5];
const sky = clockworkSky();
const at = (iso: string): UtcMs => utcMs(Date.parse(iso));
const hoursAhead =
  (hours: number): LocalClock =>
  () =>
    hours * HOUR;

function day(found: TamilDay | NoSunrise): TamilDay {
  if (found.kind === "noSunrise") throw new Error(`the Sun ${found.sun}`);
  return found;
}

describe("PAN-001 the weekday is the one on which the Tamil day began", () => {
  // Longitude 82.5 east with a clock 5.5 hours ahead: noon is at 12:00 local time and sunrise at
  // 05:56:40. 4 March 2026 is a Wednesday.
  const india = place(0, 82.5);
  const clock = hoursAhead(5.5);
  const weekdayAt = (local: string) =>
    day(tamilDayAt(sky, india, clock, at(`${local}+05:30`))).vaaram;

  it("keeps the previous weekday from midnight until sunrise", () => {
    expect(weekdayAt("2026-03-04T00:00:00")).toBe(TUESDAY);
    expect(weekdayAt("2026-03-04T05:00:00")).toBe(TUESDAY);
    expect(weekdayAt("2026-03-04T05:56:40")).toBe(TUESDAY);
    expect(weekdayAt("2026-03-04T05:56:41")).toBe(WEDNESDAY);
    expect(weekdayAt("2026-03-04T23:59:59")).toBe(WEDNESDAY);
    expect(weekdayAt("2026-03-05T05:56:40")).toBe(WEDNESDAY);
    expect(weekdayAt("2026-03-05T05:56:41")).toBe(THURSDAY);
  });

  it("changes in the very millisecond of sunrise", () => {
    const { sunrise } = day(tamilDayAt(sky, india, clock, at("2026-03-04T12:00:00+05:30")));
    for (const [step, weekday] of [
      [-1000, TUESDAY],
      [-1, TUESDAY],
      [0, WEDNESDAY],
      [1, WEDNESDAY],
      [1000, WEDNESDAY],
    ] as const) {
      expect(day(tamilDayAt(sky, india, clock, utcMs(sunrise + step))).vaaram).toBe(weekday);
    }
  });

  it("is right before 1970, when instants are negative", () => {
    // 1 March 1960 was a Tuesday.
    expect(weekdayAt("1960-03-01T12:00:00")).toBe(TUESDAY);
    expect(weekdayAt("1960-03-01T05:00:00")).toBe(MONDAY);
  });
});

describe("PAN-001 the weekday follows the clocks of the place, not its longitude", () => {
  // Samoa lies at 172° west but keeps the date of the eastern hemisphere, 13 hours ahead of UTC.
  const samoa = place(0, -172);
  const noon = at("2026-03-04T12:00:00+13:00");

  it("agrees with the calendar in the afternoon on both sides of the date line", () => {
    expect(day(tamilDayAt(sky, samoa, hoursAhead(13), noon)).vaaram).toBe(WEDNESDAY);
    expect(day(tamilDayAt(sky, samoa, hoursAhead(-11), noon)).vaaram).toBe(TUESDAY);
  });
});

it("PAN-001 gives each Tamil day the weekday after the one before it", async () => {
  const tilted = clockworkSky({ obliquity: 23.44 });
  await fc.assert(
    fc.property(
      fc.integer({ min: -89, max: 89 }),
      fc.integer({ min: -180, max: 180 }),
      fc.integer({ min: -3, max: 3 }),
      fc.integer({ min: Date.UTC(2020, 0, 1), max: Date.UTC(2021, 0, 1) }),
      (latitude, longitude, shift, ms) => {
        const where = place(latitude, longitude);
        const clock = hoursAhead(Math.round(longitude / 15) + shift);
        const today = tamilDayAt(tilted, where, clock, utcMs(ms));
        if (today.kind === "noSunrise") return;
        const tomorrow = tamilDayAt(tilted, where, clock, today.nextSunrise);
        if (tomorrow.kind === "noSunrise") return;
        expect(tomorrow.vaaram).toBe((today.vaaram % 7) + 1);
      },
    ),
  );
});

it("PAN-001 gives the local weekday of the sunrise itself away from the poles", async () => {
  const tilted = clockworkSky({ obliquity: 23.44 });
  await fc.assert(
    fc.property(
      fc.integer({ min: -60, max: 60 }),
      fc.integer({ min: -180, max: 180 }),
      fc.integer({ min: 0, max: 3 }),
      fc.integer({ min: Date.UTC(2020, 0, 1), max: Date.UTC(2021, 0, 1) }),
      (latitude, longitude, shift, ms) => {
        const offset = (Math.round(longitude / 15) + shift) * HOUR;
        const found = day(tamilDayAt(tilted, place(latitude, longitude), () => offset, utcMs(ms)));
        expect(found.vaaram).toBe(new Date(found.sunrise + offset).getUTCDay() + 1);
      },
    ),
  );
});

it("PAN-001 names two weekdays when the Sun rises twice on one calendar date", () => {
  // At 66° north, shortly before the midnight sun, each sunrise comes minutes earlier than the
  // last. This clock shows 00:01 at one sunrise, so the next one falls on the same date.
  const tilted = clockworkSky({ obliquity: 23.44 });
  const north = place(66, 0);
  let today = day(tamilDayAt(tilted, north, hoursAhead(0), at("2026-04-01T12:00:00Z")));
  while (today.sunrise % (24 * HOUR) > 1.5 * HOUR) {
    today = day(tamilDayAt(tilted, north, hoursAhead(0), today.nextSunrise));
  }
  const midnight = Math.floor(today.sunrise / (24 * HOUR)) * 24 * HOUR;
  const clock = () => midnight + 60_000 - today.sunrise;
  const date = (ms: number) => new Date(ms + clock()).toISOString().slice(0, 10);
  expect(date(today.nextSunrise)).toBe(date(today.sunrise));

  const first = day(tamilDayAt(tilted, north, clock, today.sunrise)).vaaram;
  const second = day(tamilDayAt(tilted, north, clock, today.nextSunrise)).vaaram;
  expect(second).toBe((first % 7) + 1);
});

it("PAN-001 has no weekday where the Sun does not rise", () => {
  const north = clockworkSky({
    sun: { at: at("2026-03-04T00:00:00Z"), degrees: 90, perDay: 0 },
    obliquity: 20,
  });
  const found = tamilDayAt(north, place(80, 0), hoursAhead(0), at("2026-03-04T12:00:00Z"));
  expect(found).toEqual({ kind: "noSunrise", sun: "staysUp" });
});
