import type { Sky } from "../ephemeris/sky.ts";
import type { Brand } from "../units/angle.ts";
import { interval, type UtcMs, utcMs } from "../units/instant.ts";
import type { Place } from "../units/place.ts";
import { type NoSunrise, sunrisesDuring } from "./sunrise.ts";
import { type DatedTamilDay, datedTamilDayAt } from "./tamil-date.ts";
import { type LocalClock, weekdayNumber } from "./tamil-day.ts";

/** The weekday of the date on the wall calendar, only for showing. 1 is Sunday. */
export type CalendarWeekday = Brand<number, "CalendarWeekday">;

export interface DaysShown {
  readonly calendarWeekday: CalendarWeekday;
  readonly tamil: DatedTamilDay | NoSunrise;
  /** True from midnight until sunrise. */
  readonly differ: boolean;
  /** Set when a sunrise is so close that the birth may belong to the day on its other side. */
  readonly nearSunrise: {
    readonly sunrise: UtcMs;
    readonly otherDay: DatedTamilDay | NoSunrise;
  } | null;
}

const MINUTE_MS = 60_000;

/**
 * How far from sunrise a birth time is still uncertain, by clock error or by another definition
 * of sunrise. Far from the equator the Sun rises at a flatter angle, so definitions differ more.
 * Source: SPEC.md, TIME-006.
 */
function closeToSunriseMs(place: Place): number {
  return (Math.abs(place.latitude) <= 40 ? 5 : 12) * MINUTE_MS;
}

/** What is needed to show the calendar day beside the Tamil day. */
export function daysAt(sky: Sky, place: Place, clock: LocalClock, at: UtcMs): DaysShown {
  const tamil = datedTamilDayAt(sky, place, clock, at);
  const weekday = weekdayNumber(at + clock(at));
  return {
    calendarWeekday: weekday as CalendarWeekday,
    tamil,
    differ: tamil.kind === "day" && tamil.vaaram !== weekday,
    nearSunrise: nearSunrise(sky, place, clock, at),
  };
}

function nearSunrise(
  sky: Sky,
  place: Place,
  clock: LocalClock,
  at: UtcMs,
): DaysShown["nearSunrise"] {
  const close = closeToSunriseMs(place);
  // The limit itself counts on both sides, so the interval ends 1 ms later.
  const around = interval(utcMs(at - close), utcMs(at + close + 1));
  const [sunrise] = sunrisesDuring(sky, place, around);
  if (sunrise === undefined) return null;
  const otherSide = at < sunrise ? sunrise : utcMs(sunrise - 1);
  return { sunrise, otherDay: datedTamilDayAt(sky, place, clock, otherSide) };
}
