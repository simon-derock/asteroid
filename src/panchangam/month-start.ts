import type { Sky } from "../ephemeris/sky.ts";
import { interval, utcMs } from "../units/instant.ts";
import type { Place } from "../units/place.ts";
import { addDays, type CivilDate, civilDate, dayNumber } from "../units/zone-index.ts";
import { partsDuring } from "./growing-angle.ts";
import type { NoSunrise } from "./sunrise.ts";
import { monthStart, SUN_SIGN } from "./tamil-date.ts";
import { type LocalClock, middleOfDaylight } from "./tamil-day.ts";

const DAY_MS = 86_400_000;

/**
 * The local date of the first day of the Tamil month that begins in a calendar year, from 1900 to
 * 2099. `month` is 1 for Chithirai to 12 for Panguni. In these years Thai begins in the middle of
 * January and Margazhi in the middle of December, so each month begins exactly once in a year.
 */
export function tamilMonthStart(
  sky: Sky,
  place: Place,
  clock: LocalClock,
  month: number,
  year: number,
): CivilDate | NoSunrise {
  const newYear = civilDate(year, 1, 1);
  const during = interval(
    utcMs(dayNumber(newYear) * DAY_MS),
    utcMs((dayNumber(civilDate(year, 12, 31)) + 1) * DAY_MS),
  );
  const sign = partsDuring(sky, SUN_SIGN, during).find(
    ({ index, start }) => index === month - 1 && start >= during.start,
  );
  if (sign === undefined) throw new RangeError(`no Tamil month ${month} begins in ${year}`);

  const start = monthStart(sky, place, sign.start);
  if (start.kind === "noSunrise") return start;
  const midday = middleOfDaylight(start.firstDay);
  const daysPassed = Math.floor((midday + clock(midday)) / DAY_MS) - dayNumber(newYear);
  return addDays(newYear, daysPassed);
}
