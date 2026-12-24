import type { Sky } from "../ephemeris/sky.ts";
import type { Brand } from "../units/angle.ts";
import { type UtcMs, utcMs } from "../units/instant.ts";
import type { Place } from "../units/place.ts";
import { type NoSunrise, type SolarDay, solarDayAt } from "./sunrise.ts";

/**
 * The weekday of a Tamil day: 1 is Sunday and 7 is Saturday. It is a type of its own, so the
 * weekday of a calendar date cannot be passed where this one is needed.
 */
export type Vaaram = Brand<number, "Vaaram">;

/** The milliseconds to add to UTC to read the clocks of a place at an instant. */
export type LocalClock = (at: UtcMs) => number;

/** From one sunrise to the next, by `tamilDay.v1`. */
export interface TamilDay extends SolarDay {
  readonly vaaram: Vaaram;
}

const DAY_MS = 86_400_000;

/** The Tamil day that `at` belongs to. Before sunrise, that is the day before. */
export function tamilDayAt(
  sky: Sky,
  place: Place,
  clock: LocalClock,
  at: UtcMs,
): TamilDay | NoSunrise {
  const day = solarDayAt(sky, place, at);
  if (day.kind === "noSunrise") return day;
  // Clocks, not the longitude, decide the date: Samoa lies at 172° west but keeps the date of the
  // eastern hemisphere. The date is read in the middle of the daylight, which is never near midnight.
  // Beyond 65° of latitude the Sun can rise at 00:05 and again at 23:55 of the same date, and
  // reading it at sunrise would then name one weekday twice.
  const midday = middleOfDaylight(day);
  return { ...day, vaaram: weekdayNumber(midday + clock(midday)) as Vaaram };
}

export function middleOfDaylight(day: SolarDay): UtcMs {
  return utcMs(Math.floor((day.sunrise + day.sunset) / 2));
}

/** 1 is Sunday. `localMs` counts from 1970-01-01, a Thursday, on the local clock. */
export function weekdayNumber(localMs: number): number {
  const days = Math.floor(localMs / DAY_MS) + 4;
  return (((days % 7) + 7) % 7) + 1;
}
