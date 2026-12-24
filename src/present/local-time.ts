import type { LocalClock } from "../panchangam/index.ts";
import type { Interval, UtcMs } from "../units/instant.ts";
import type { CalendarDate, Phrasebook } from "./phrasebook.ts";

const MINUTE_MS = 60_000;
const DAY_MS = 86_400_000;
const DAY_MINUTES = 1440;

/** What a calendar and a clock without a second hand show (NUM-003). */
export interface Reading {
  readonly date: CalendarDate;
  /** From midnight, 0 to 1439. */
  readonly minute: number;
  /** 1 is Sunday. */
  readonly weekday: number;
}

export function readingAt(at: UtcMs, clock: LocalClock): Reading {
  const minutes = localMinutes(at, clock(at));
  const day = Math.floor(minutes / DAY_MINUTES);
  const date = new Date(day * DAY_MS);
  return {
    date: {
      year: date.getUTCFullYear(),
      month: date.getUTCMonth() + 1,
      day: date.getUTCDate(),
    },
    minute: minutes - day * DAY_MINUTES,
    weekday: date.getUTCDay() + 1,
  };
}

/** The clock time, with the date in front when it is not the date of `reader`. */
export function timeText(
  at: UtcMs,
  reader: CalendarDate,
  clock: LocalClock,
  phrases: Phrasebook,
): string {
  const { date, minute } = readingAt(at, clock);
  const time = phrases.clock(minute);
  if (date.year !== reader.year) return phrases.dateAndClock(phrases.date(date), time);
  if (date.month === reader.month && date.day === reader.day) return time;
  return phrases.dateAndClock(phrases.dateWithoutYear(date), time);
}

/** "until 6:58 am" for what has begun by `now`, and "from 6:58 am to 5:12 am" for what comes later. */
export function spanText(
  { start, end }: Interval,
  now: UtcMs,
  clock: LocalClock,
  phrases: Phrasebook,
): string {
  const reader = readingAt(now, clock).date;
  const endText = timeText(end, reader, clock, phrases);
  if (start <= now) return phrases.until(endText);
  return phrases.fromTo(timeText(start, reader, clock, phrases), endText);
}

/** Counted from the minutes on the clock, so it agrees with the start and end that are shown. */
export function lengthText({ start, end }: Interval, clock: LocalClock, phrases: Phrasebook) {
  // One offset for both ends: a clock change inside the span does not change how long it lasts.
  const offset = clock(start);
  return phrases.length(localMinutes(end, offset) - localMinutes(start, offset));
}

const localMinutes = (at: UtcMs, offset: number): number => Math.floor((at + offset) / MINUTE_MS);
