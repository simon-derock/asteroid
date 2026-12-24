import { civilDate, dayNumber } from "../units/zone-index.ts";

// Days as whole numbers since 1970-01-01, so ranges can be counted and compared.

/** Both days are included, as on a board. */
export interface Days {
  readonly from: number;
  readonly to: number;
}

const DAY_MS = 86_400_000;
const THURSDAY = 4;
export const FIRST_DAY = dayNumber(civilDate(1900, 1, 1));
export const LAST_DAY = dayNumber(civilDate(2099, 12, 31));

/** The day, or undefined for 30 February and for years outside 1900 to 2099 (TIME-003). */
export function dayOf(year: number, month: number, day: number): number | undefined {
  const at = Date.UTC(year, month - 1, day);
  const real = new Date(at);
  const exists = real.getUTCMonth() === month - 1 && real.getUTCDate() === day;
  return exists && year >= 1900 && year <= 2099 ? at / DAY_MS : undefined;
}

export function partsOfDay(day: number) {
  const date = new Date(day * DAY_MS);
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate() };
}

/** `YYYY-MM-DD`. */
export function isoOf(day: number): string {
  return new Date(day * DAY_MS).toISOString().slice(0, 10);
}

/** The reverse of `isoOf`. Throws a RangeError for anything that is not a date. */
export function dayOfIso(date: string): number {
  const [year = 0, month = 0, day = 0] = date.split("-").map(Number);
  const found = dayOf(year, month, day);
  if (found === undefined) throw new RangeError(`not a date: ${date}`);
  return found;
}

/** 1 is Sunday. */
export function weekdayNumber(day: number): number {
  return ((((day + THURSDAY) % 7) + 7) % 7) + 1;
}

/** The same date `months` later, or the last day of that month when it is shorter. */
export function monthsLater(day: number, months: number): number {
  const parts = partsOfDay(day);
  const first = new Date(Date.UTC(parts.year, parts.month - 1 + months, 1));
  const length = new Date(
    Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0),
  ).getUTCDate();
  return first.getTime() / DAY_MS + Math.min(parts.day, length) - 1;
}

/** Cut to the years the app covers, or undefined when nothing is left. */
export function withinRange({ from, to }: Days): Days | undefined {
  const cut = { from: Math.max(from, FIRST_DAY), to: Math.min(to, LAST_DAY) };
  return cut.from <= cut.to ? cut : undefined;
}
