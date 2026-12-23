import type { Sky } from "../ephemeris/sky.ts";
import { type Brand, SIGN_MAS } from "../units/angle.ts";
import type { UtcMs } from "../units/instant.ts";
import type { Place } from "../units/place.ts";
import { type GrowingAngle, partStartAt } from "./growing-angle.ts";
import { type NoSunrise, type SolarDay, solarDayAt } from "./sunrise.ts";
import { type LocalClock, middleOfDaylight, type TamilDay, tamilDayAt } from "./tamil-day.ts";

/** 1 is Chithirai and 12 is Panguni. It is the number of the sign the Sun is in at sunset. */
export type TamilMonth = Brand<number, "TamilMonth">;

export interface TamilDate {
  readonly kind: "tamilDate";
  readonly month: TamilMonth;
  /** 1 on the first day of the month, up to 32. */
  readonly day: number;
}

export interface DatedTamilDay extends TamilDay {
  readonly date: TamilDate | NoSunrise;
}

const DAY_MS = 86_400_000;

// Measured with DE440s every 6 hours from 1900 to 2100: 0.952 to 1.020 degrees a day.
const SUN_SIGN: GrowingAngle = {
  exactAt: (sky, at) => sky.exactSiderealLongitude("sun", at),
  partMas: SIGN_MAS,
  slowest: 0.9,
  fastest: 1.1,
};

/**
 * The Tamil month and date of a day, by `tamilMonth.v1`: a month begins on the first Tamil day
 * whose sunset finds the Sun in the new sign. Near the poles there may be no such sunset; then
 * there is no date to count from, and the answer says so.
 */
export function tamilDateOf(sky: Sky, place: Place, day: SolarDay): TamilDate | NoSunrise {
  const sign = partStartAt(sky, SUN_SIGN, day.sunset);
  const first = firstDayWithSunsetFrom(sky, place, sign.start);
  if (first.kind === "noSunrise") return first;
  // The middles of two daylights are whole days apart, give or take minutes, so this is exact.
  const passed = Math.round((middleOfDaylight(day) - middleOfDaylight(first)) / DAY_MS);
  return { kind: "tamilDate", month: (sign.index + 1) as TamilMonth, day: passed + 1 };
}

function firstDayWithSunsetFrom(sky: Sky, place: Place, at: UtcMs): SolarDay | NoSunrise {
  const day = solarDayAt(sky, place, at);
  if (day.kind === "noSunrise" || at <= day.sunset) return day;
  return solarDayAt(sky, place, day.nextSunrise);
}

/** The Tamil day that `at` belongs to, with its weekday and its date. */
export function datedTamilDayAt(
  sky: Sky,
  place: Place,
  clock: LocalClock,
  at: UtcMs,
): DatedTamilDay | NoSunrise {
  const day = tamilDayAt(sky, place, clock, at);
  if (day.kind === "noSunrise") return day;
  return { ...day, date: tamilDateOf(sky, place, day) };
}
