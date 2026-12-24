import type { Sky } from "../ephemeris/sky.ts";
import { type Brand, SIGN_MAS } from "../units/angle.ts";
import { type UtcMs, utcMs } from "../units/instant.ts";
import type { Place } from "../units/place.ts";
import { type GrowingAngle, partIndexAt, partStartAt } from "./growing-angle.ts";
import { type NoSunrise, type SolarDay, solarDayAt } from "./sunrise.ts";
import { type LocalClock, middleOfDaylight, type TamilDay, tamilDayAt } from "./tamil-day.ts";

/** 1 is Chithirai and 12 is Panguni. It is the number of the sign the Sun is in at sunset. */
export type TamilMonth = Brand<number, "TamilMonth">;

export interface TamilDate {
  readonly kind: "tamilDate";
  readonly month: TamilMonth;
  /** 1 on the first day of the month, up to 32. */
  readonly day: number;
  /** Usually empty. Otherwise, the months whose first day hangs on less than a minute. */
  readonly closeStarts: readonly CloseStart[];
}

/** The Sun entered the month's sign within 60 seconds of a sunset. */
export interface CloseStart {
  readonly month: TamilMonth;
  /** Where the month could begin instead, a day before or after the day it begins on here. */
  readonly couldBegin: "earlier" | "later";
}

export interface DatedTamilDay extends TamilDay {
  readonly date: TamilDate | NoSunrise;
}

const DAY_MS = 86_400_000;
/** Source: SPEC.md, PAN-008. */
const CLOSE_TO_SUNSET_MS = 60_000;

// Measured with DE440s every 6 hours from 1900 to 2100: 0.952 to 1.020 degrees a day.
export const SUN_SIGN: GrowingAngle = {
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
  const start = monthStart(sky, place, sign.start);
  if (start.kind === "noSunrise") return start;
  // The middles of two daylights are whole days apart, give or take minutes, so this is exact.
  const passed = Math.round((middleOfDaylight(day) - middleOfDaylight(start.firstDay)) / DAY_MS);

  const month = (sign.index + 1) as TamilMonth;
  const closeStarts: CloseStart[] = [];
  if (start.couldBegin) closeStarts.push({ month, couldBegin: start.couldBegin });
  // On the last day of a month, the next one may have missed this sunset by seconds.
  const soon = partIndexAt(sky, SUN_SIGN, utcMs(day.sunset + CLOSE_TO_SUNSET_MS));
  if (soon !== sign.index) {
    closeStarts.push({ month: (soon + 1) as TamilMonth, couldBegin: "earlier" });
  }
  return { kind: "tamilDate", month, day: passed + 1, closeStarts };
}

export interface MonthStart {
  readonly kind: "monthStart";
  readonly firstDay: SolarDay;
  readonly couldBegin: CloseStart["couldBegin"] | null;
}

export function monthStart(sky: Sky, place: Place, sunEnters: UtcMs): MonthStart | NoSunrise {
  const day = solarDayAt(sky, place, sunEnters);
  if (day.kind === "noSunrise") return day;
  const isClose = Math.abs(sunEnters - day.sunset) <= CLOSE_TO_SUNSET_MS;
  if (sunEnters <= day.sunset) {
    return { kind: "monthStart", firstDay: day, couldBegin: isClose ? "later" : null };
  }
  const next = solarDayAt(sky, place, day.nextSunrise);
  if (next.kind === "noSunrise") return next;
  return { kind: "monthStart", firstDay: next, couldBegin: isClose ? "earlier" : null };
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
