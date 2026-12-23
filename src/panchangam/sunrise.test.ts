import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { DEGREE_MAS } from "../units/angle.ts";
import { type UtcMs, utcMs } from "../units/instant.ts";
import { place } from "../units/place.ts";
import { type NoSunrise, type SolarDay, solarDayAt } from "./sunrise.ts";
import { clockworkSky } from "./testing/clockwork-sky.ts";

const DAY = 86_400_000;
const HOUR = 3_600_000;
const at = (iso: string): UtcMs => utcMs(Date.parse(iso));

function day(found: SolarDay | NoSunrise): SolarDay {
  if (found.kind === "noSunrise") throw new Error(`the Sun ${found.sun}`);
  return found;
}

// The Sun's centre stands at −50′ when seen from the surface, which is −50′ + 8.794″ seen from the
// Earth's centre. On the equator with no tilt, the hour angle is then 90°49′51.206″, and the Sun
// covers it in 326,991.206″ / 15 = 21,799.414 seconds.
const HALF_DAYLIGHT = 21_799_414;

describe("sunrise.v1 at the equator, worked out by hand", () => {
  const sky = clockworkSky();
  const equator = place(0, 0);

  it("PAN-001 finds the sunrise that began the day, the sunset and the next sunrise", () => {
    const found = day(solarDayAt(sky, equator, at("2026-03-04T12:00:00Z")));
    const noon = Date.parse("2026-03-04T12:00:00Z");
    expect(Math.abs(found.sunrise - (noon - HALF_DAYLIGHT))).toBeLessThanOrEqual(1);
    expect(Math.abs(found.sunset - (noon + HALF_DAYLIGHT))).toBeLessThanOrEqual(1);
    expect(Math.abs(found.nextSunrise - (noon + DAY - HALF_DAYLIGHT))).toBeLessThanOrEqual(1);
  });

  it("PAN-001 moves with the longitude, 4 minutes for each degree", () => {
    const greenwich = day(solarDayAt(sky, equator, at("2026-03-04T12:00:00Z")));
    const east = day(solarDayAt(sky, place(0, 80), at("2026-03-04T12:00:00Z")));
    expect(Math.abs(greenwich.sunrise - east.sunrise - 80 * 240_000)).toBeLessThanOrEqual(1);
  });

  it("PAN-001 starts the new day in the very millisecond of sunrise", () => {
    const { sunrise, nextSunrise } = day(solarDayAt(sky, equator, at("2026-03-04T12:00:00Z")));
    const before = day(solarDayAt(sky, equator, utcMs(sunrise - 1)));
    expect(before.nextSunrise).toBe(sunrise);
    expect(day(solarDayAt(sky, equator, sunrise)).sunrise).toBe(sunrise);
    expect(day(solarDayAt(sky, equator, utcMs(sunrise + 1))).sunrise).toBe(sunrise);
    expect(day(solarDayAt(sky, equator, utcMs(nextSunrise - 1))).sunrise).toBe(sunrise);
    expect(day(solarDayAt(sky, equator, nextSunrise)).sunrise).toBe(nextSunrise);
  });
});

describe("sunrise.v1 near the poles", () => {
  // The Sun stands still at its northernmost point, 20° north, so every day is the same.
  const sky = clockworkSky({
    sun: { at: at("2026-03-04T00:00:00Z"), degrees: 90, perDay: 0 },
    obliquity: 20,
  });
  const noon = at("2026-03-04T12:00:00Z");

  it("PAN-001 says so when the Sun does not set or does not rise", () => {
    expect(solarDayAt(sky, place(75, 0), noon)).toEqual({ kind: "noSunrise", sun: "staysUp" });
    expect(solarDayAt(sky, place(-75, 0), noon)).toEqual({ kind: "noSunrise", sun: "staysDown" });
    expect(solarDayAt(sky, place(90, 0), noon)).toEqual({ kind: "noSunrise", sun: "staysUp" });
    expect(solarDayAt(sky, place(-90, 0), noon)).toEqual({ kind: "noSunrise", sun: "staysDown" });
  });

  // At midnight the Sun stands at latitude − 70°, and at noon in the south at 70° − |latitude|.
  const RISING = -(50 * 60_000 - 8_794) / DEGREE_MAS;
  const SECOND = 1e-6;

  it("PAN-001 finds a night and a daylight of a few minutes", () => {
    const night = day(solarDayAt(sky, place(70 + RISING - 0.001, 0), noon));
    expect(night.nextSunrise - night.sunset).toBeGreaterThan(0);
    expect(night.nextSunrise - night.sunset).toBeLessThan(5 * 60_000);
    const daylight = day(solarDayAt(sky, place(-(70 - RISING - 0.001), 0), noon));
    expect(daylight.sunset - daylight.sunrise).toBeGreaterThan(0);
    expect(daylight.sunset - daylight.sunrise).toBeLessThan(5 * 60_000);
  });

  it("PAN-001 tells the last short night from no night at all", () => {
    expect(solarDayAt(sky, place(70 + RISING - 5 * SECOND, 0), noon).kind).toBe("day");
    expect(solarDayAt(sky, place(70 + RISING + 5 * SECOND, 0), noon).kind).toBe("noSunrise");
    expect(solarDayAt(sky, place(-(70 - RISING - 5 * SECOND), 0), noon).kind).toBe("day");
    expect(solarDayAt(sky, place(-(70 - RISING + 5 * SECOND), 0), noon).kind).toBe("noSunrise");
  });
});

it("PAN-001 keeps every instant between its sunrise and the next", async () => {
  const sky = clockworkSky({ obliquity: 23.44 });
  await fc.assert(
    fc.property(
      fc.integer({ min: -85, max: 85 }),
      fc.integer({ min: -180, max: 180 }),
      fc.integer({ min: Date.UTC(2020, 0, 1), max: Date.UTC(2021, 0, 1) }),
      (latitude, longitude, ms) => {
        const found = solarDayAt(sky, place(latitude, longitude), utcMs(ms));
        if (found.kind === "noSunrise") return;
        expect(found.sunrise).toBeLessThanOrEqual(ms);
        expect(found.nextSunrise).toBeGreaterThan(ms);
        expect(found.sunset).toBeGreaterThan(found.sunrise);
        expect(found.sunset).toBeLessThan(found.nextSunrise);
        expect(found.nextSunrise - found.sunrise).toBeLessThan(36 * HOUR);
      },
    ),
  );
});

describe("sunrise.v1 compared with checking the altitude every two minutes", () => {
  const sky = clockworkSky({ obliquity: 23.44 });
  const RADIANS = Math.PI / 180;
  const STEP = 120_000;

  // The textbook route by declination and hour angle, unlike the one in the code.
  function isUp(latitude: number, ms: number): boolean {
    const longitude = (sky.exactSiderealLongitude("sun", utcMs(ms)) / DEGREE_MAS) * RADIANS;
    const declination = Math.asin(Math.sin(23.44 * RADIANS) * Math.sin(longitude));
    const hourAngle = ((ms % DAY) / DAY - 0.5) * 2 * Math.PI;
    const altitude = Math.asin(
      Math.sin(latitude * RADIANS) * Math.sin(declination) +
        Math.cos(latitude * RADIANS) * Math.cos(declination) * Math.cos(hourAngle),
    );
    return altitude >= (-50 / 60 + 8.794 / 3600) * RADIANS;
  }

  it.each([13, 65, 66, 68.5, -75, 89])("PAN-001 agrees at latitude %s for a year", (latitude) => {
    const from = Date.UTC(2025, 11, 1);
    const sunrises: number[] = [];
    for (let ms = from; ms < from + 400 * DAY; ms += STEP) {
      if (!isUp(latitude, ms - STEP) && isUp(latitude, ms)) sunrises.push(ms);
    }
    let days = 0;
    let gaps = 0;
    for (let i = 0; i + 1 < sunrises.length; i++) {
      const [first, second] = [sunrises[i] ?? 0, sunrises[i + 1] ?? 0];
      const found = solarDayAt(sky, place(latitude, 0), utcMs(first + STEP));
      if (second - first < 36 * HOUR) {
        days++;
        expect(first - day(found).sunrise).toBeGreaterThanOrEqual(0);
        expect(first - day(found).sunrise).toBeLessThanOrEqual(STEP);
        expect(second - day(found).nextSunrise).toBeLessThanOrEqual(STEP);
      } else {
        gaps++;
        const sun = isUp(latitude, (first + second) / 2) ? "staysUp" : "staysDown";
        expect(found).toEqual({ kind: "noSunrise", sun });
      }
    }
    // The Sun skips sunrises only beyond 90° − 23.44° − 0.83° of latitude.
    expect(days).toBeGreaterThan(0);
    expect(gaps > 0).toBe(Math.abs(latitude) > 65.73);
  });

  // The Sun is lowest 12 minutes before midnight here, because its declination falls quickly. It
  // is down for 5 minutes, and up again at midnight itself.
  it("PAN-001 finds a night that is over before midnight", () => {
    const latitude = 88.772891;
    const evening = Date.UTC(2026, 7, 12, 23);
    const down: number[] = [];
    for (let ms = evening; ms < evening + 2 * HOUR; ms += 1000) {
      if (!isUp(latitude, ms)) down.push(ms);
    }
    const [first = 0, last = 0] = [down[0], down.at(-1)];
    expect(last).toBeLessThan(Date.UTC(2026, 7, 13));
    const { sunset, nextSunrise } = day(solarDayAt(sky, place(latitude, 0), utcMs(evening)));
    expect(first - sunset).toBeGreaterThanOrEqual(0);
    expect(first - sunset).toBeLessThan(1000);
    expect(nextSunrise - last).toBeGreaterThan(0);
    expect(nextSunrise - last).toBeLessThanOrEqual(1000);
  });
});
