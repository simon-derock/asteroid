import type { Brand } from "./angle.ts";

// Dates and clock times as people write them, before any time zone is known.

const FIRST_YEAR = 1900;
const LAST_YEAR = 2099;
const DAY_MS = 86_400_000;

/** A day that exists, from 1900-01-01 to 2099-12-31 (TIME-003). */
export type CivilDate = Brand<
  { readonly year: number; readonly month: number; readonly day: number },
  "CivilDate"
>;

/** A time from 00:00 up to but not including 24:00. */
export type ClockTime = Brand<
  {
    readonly hour: number;
    readonly minute: number;
    readonly second: number;
    readonly millisecond: number;
  },
  "ClockTime"
>;

/** What a calendar and a wall clock show. It becomes an instant only with a zone. */
export interface LocalTime {
  readonly date: CivilDate;
  readonly time: ClockTime;
}

/** Whole days since 1970-01-01. */
export type DayNumber = Brand<number, "DayNumber">;

/** Milliseconds a wall clock has counted since it showed 1970-01-01 00:00. Not an instant. */
export type WallMs = Brand<number, "WallMs">;

export const WEEKDAYS = [
  "sunday",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
] as const;
export type Weekday = (typeof WEEKDAYS)[number];

/** Checks a date as typed. Throws a RangeError for 30 February and for years out of range. */
export function civilDate(year: number, month: number, day: number): CivilDate {
  // Date moves 30 February on to March, so a date exists only if it comes back unchanged.
  const real = new Date(Date.UTC(year, month - 1, day));
  const exists =
    real.getUTCFullYear() === year && real.getUTCMonth() === month - 1 && real.getUTCDate() === day;
  if (!exists || year < FIRST_YEAR || year > LAST_YEAR) {
    throw new RangeError(`not a date from 1900 to 2099: ${year}-${month}-${day}`);
  }
  return { year, month, day } as CivilDate;
}

/** Checks a time as typed. Throws a RangeError for 24:00 and for a leap second. */
export function clockTime(hour: number, minute: number, second = 0, millisecond = 0): ClockTime {
  const valid =
    isWholeBelow(hour, 24) &&
    isWholeBelow(minute, 60) &&
    isWholeBelow(second, 60) &&
    isWholeBelow(millisecond, 1000);
  if (!valid) throw new RangeError(`not a time: ${hour}:${minute}:${second}.${millisecond}`);
  return { hour, minute, second, millisecond } as ClockTime;
}

export function dayNumber(date: CivilDate): DayNumber {
  return (Date.UTC(date.year, date.month - 1, date.day) / DAY_MS) as DayNumber;
}

export function weekdayOf(date: CivilDate): Weekday {
  const day = new Date(Date.UTC(date.year, date.month - 1, date.day)).getUTCDay();
  return WEEKDAYS[day] as Weekday;
}

/** Throws a RangeError when the result is outside the range. `days` may be negative. */
export function addDays(date: CivilDate, days: number): CivilDate {
  if (!Number.isInteger(days)) throw new RangeError(`not a number of days: ${days}`);
  return localAt((dayNumber(date) + days) * DAY_MS).date;
}

/** For zone conversion only. Other code uses `LocalTime`. */
export function wallMs({ date, time }: LocalTime): WallMs {
  const minutes = time.hour * 60 + time.minute;
  const inDay = (minutes * 60 + time.second) * 1000 + time.millisecond;
  return (dayNumber(date) * DAY_MS + inDay) as WallMs;
}

/** The reverse of `wallMs`. Throws a RangeError when the date is outside the range. */
export function localAt(wall: number): LocalTime {
  const at = new Date(wall);
  return {
    date: civilDate(at.getUTCFullYear(), at.getUTCMonth() + 1, at.getUTCDate()),
    time: clockTime(
      at.getUTCHours(),
      at.getUTCMinutes(),
      at.getUTCSeconds(),
      at.getUTCMilliseconds(),
    ),
  };
}

function isWholeBelow(value: number, limit: number): boolean {
  return Number.isInteger(value) && value >= 0 && value < limit;
}
