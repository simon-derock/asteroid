import type { Board } from "../present/contract.ts";
import { type Windows, windowsOf } from "../solver/index.ts";
import type { Interval, UtcMs } from "../units/instant.ts";
import { addDays, type CivilDate, clockTime, dayNumber } from "../units/zone-index.ts";
import { dateFrom, firstInstantOf, type Site, timeFrom } from "./site.ts";

const MIDNIGHT = clockTime(0, 0);

/** The dates and the hours of a board, as anything that has them. */
export type Dates = Pick<Board, "from" | "to" | "hours">;

/**
 * The time a board leaves open: whole days, or some hours of each day on the clocks of the place.
 * Hours that run past midnight belong to the date on which they begin.
 */
export function openTimes({ from, to, hours }: Dates, site: Site): Windows {
  const first = dateFrom(from);
  const last = dateFrom(to);
  if (hours === undefined) {
    return windowsOf(between(firstInstantOf(first, MIDNIGHT, site), midnightAfter(last, site)));
  }
  const opens = timeFrom(hours.from);
  const closes = timeFrom(hours.to);
  const minutes = (time: typeof opens): number => time.hour * 60 + time.minute;
  const endsAtMidnight = minutes(closes) === 0;
  const pastMidnight = minutes(closes) < minutes(opens);

  const open: Interval[] = [];
  for (let date = first; dayNumber(date) <= dayNumber(last); ) {
    const next = dayAfter(date);
    const start = firstInstantOf(date, opens, site);
    // The last date of the calendar has no morning after it.
    const end =
      endsAtMidnight || (pastMidnight && next === undefined)
        ? midnightAfter(date, site)
        : firstInstantOf(pastMidnight && next !== undefined ? next : date, closes, site);
    open.push(...between(start, end));
    if (next === undefined) break;
    date = next;
  }
  return windowsOf(open);
}

/** Nothing where a clock change skipped all of it. */
function between(start: UtcMs, end: UtcMs): readonly Interval[] {
  return start < end ? [{ start, end }] : [];
}

function midnightAfter(date: CivilDate, site: Site): UtcMs {
  const next = dayAfter(date);
  if (next !== undefined) return firstInstantOf(next, MIDNIGHT, site);
  return (firstInstantOf(date, clockTime(23, 59, 59, 999), site) + 1) as UtcMs;
}

/** Undefined after 2099-12-31, the last date there is (TIME-003). */
function dayAfter(date: CivilDate): CivilDate | undefined {
  return date.year === 2099 && date.month === 12 && date.day === 31 ? undefined : addDays(date, 1);
}
