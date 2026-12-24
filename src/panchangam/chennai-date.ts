import type { Sky } from "../ephemeris/sky.ts";
import { type UtcMs, utcMs } from "../units/instant.ts";
import { type Place, place as placeAt } from "../units/place.ts";
import { solarDayAt } from "./sunrise.ts";
import { datedTamilDayAt, type TamilDate, tamilDateOf } from "./tamil-date.ts";
import { type LocalClock, middleOfDaylight } from "./tamil-day.ts";

const DAY_MS = 86_400_000;
/** Source: SPEC.md section 20. */
const CHENNAI = placeAt(13.0827, 80.2707);
/** 12:00 in India, UTC+05:30, in milliseconds after 00:00 UTC of the same date. */
const NOON_IN_INDIA_MS = 6.5 * 3_600_000;

/**
 * The Tamil date in Chennai for the calendar date on which the local Tamil day began, or null when
 * the local date is the same. A month begins by the local sunset, so abroad the two can be a day
 * apart. A `Place` does not say its country: ask this only for places outside India (PAN-011).
 */
export function chennaiDateIfDifferent(
  sky: Sky,
  place: Place,
  clock: LocalClock,
  at: UtcMs,
): TamilDate | null {
  const local = datedTamilDayAt(sky, place, clock, at);
  const moment = local.kind === "day" ? middleOfDaylight(local) : at;
  const date = Math.floor((moment + clock(moment)) / DAY_MS) * DAY_MS;
  const inChennai = dateInChennai(sky, utcMs(date + NOON_IN_INDIA_MS));
  if (local.kind === "day" && local.date.kind === "tamilDate") {
    const { month, day } = local.date;
    if (month === inChennai.month && day === inChennai.day) return null;
  }
  return inChennai;
}

function dateInChennai(sky: Sky, noon: UtcMs): TamilDate {
  const day = solarDayAt(sky, CHENNAI, noon);
  const date = day.kind === "day" ? tamilDateOf(sky, CHENNAI, day) : day;
  if (date.kind === "noSunrise") throw new Error("the Sun rises in Chennai every day");
  return date;
}
