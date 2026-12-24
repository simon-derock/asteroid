import type { Interval } from "../units/instant.ts";
import { type Nutation, readNutation } from "./nutation.ts";
import { centuriesSinceJ2000, DAY_MS, type TtMs } from "./time-scale.ts";

// The curve through six days: the two before, the day itself, and the three after.
const BEFORE = 2;
const DAYS_USED = 6;
/** Delta T moves an instant by less than two minutes, so a day more at each end is plenty. */
const MARGIN = 1;

/**
 * Nutation between daily values of the full series, each worked out once, when it is first needed.
 *
 * Hot path: the full series has 77 terms and took most of the time of `orientation`. The curve is
 * within 0.1 mas of it. A daily value depends on its day alone, so the order of calls never
 * changes an answer.
 */
export function dailyNutation(range: Interval): (at: TtMs, into: Nutation) => void {
  const firstDay = Math.floor(range.start / DAY_MS) - MARGIN - BEFORE;
  const days = Math.ceil(range.end / DAY_MS) - firstDay + MARGIN + DAYS_USED;
  // Longitude and obliquity of each day, side by side. Not a number means not worked out yet.
  const daily = new Float64Array(2 * days).fill(Number.NaN);
  const exact: Nutation = { longitude: 0, obliquity: 0 };

  function workOut(index: number): void {
    readNutation(centuriesSinceJ2000(((firstDay + index) * DAY_MS) as TtMs), exact);
    daily[2 * index] = exact.longitude;
    daily[2 * index + 1] = exact.obliquity;
  }

  return (at, into) => {
    const day = Math.floor(at / DAY_MS);
    const first = day - firstDay - BEFORE;
    for (let index = first; index < first + DAYS_USED; index++) {
      if (Number.isNaN(daily[2 * index] as number)) workOut(index);
    }
    // Lagrange's weights for days -2 to 3, with x from 0 up to 1. On a whole day only day 0 counts.
    const x = (at - day * DAY_MS) / DAY_MS;
    const early = (x + 2) * (x + 1) * x;
    const late = (x - 1) * (x - 2) * (x - 3);
    const a = ((x + 1) * x * late) / -120;
    const b = ((x + 2) * x * late) / 24;
    const c = ((x + 2) * (x + 1) * late) / -12;
    const d = (early * (x - 2) * (x - 3)) / 12;
    const e = (early * (x - 1) * (x - 3)) / -24;
    const f = (early * (x - 1) * (x - 2)) / 120;
    const value = (from: number): number =>
      a * (daily[from] as number) +
      b * (daily[from + 2] as number) +
      c * (daily[from + 4] as number) +
      d * (daily[from + 6] as number) +
      e * (daily[from + 8] as number) +
      f * (daily[from + 10] as number);
    into.longitude = value(2 * first);
    into.obliquity = value(2 * first + 1);
  };
}
