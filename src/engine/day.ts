import type { Sky } from "../ephemeris/index.ts";
import {
  chennaiDateIfDifferent,
  daysAt,
  LIMB_KINDS,
  type Limb,
  type LimbKind,
  limbAt,
  limbsDuring,
  type NoSunrise,
  type SolarDay,
  tamilDayAt,
} from "../panchangam/index.ts";
import type { DayView, Language, PlaceChoice } from "../present/contract.ts";
import { dayView } from "../present/index.ts";
import { type Interval, interval, type UtcMs, utcMs } from "../units/instant.ts";
import { type CivilDate, clockTime, WEEKDAYS, weekdayOf } from "../units/zone-index.ts";
import type { Loaded } from "./data.ts";
import { dateFrom, firstInstantOf, type Site, siteOf } from "./site.ts";

type DayLimbs = { readonly [K in LimbKind]: readonly Limb<K>[] };

const DAY_MS = 86_400_000;
const MIDNIGHT = clockTime(0, 0);
const NOON = clockTime(12, 0);

/**
 * The panchangam of a date: the Tamil day that begins on it. Today before sunrise, the Tamil day
 * is still the one before (TIME-005). The limbs then run from now to the end of the coming day.
 */
export function dayOn(
  { index, zones, now }: Loaded,
  choice: PlaceChoice,
  text: string,
  language: Language,
): DayView {
  const { sky } = index;
  const site = siteOf(zones, choice);
  const date = dateFrom(text);
  const midnight = firstInstantOf(date, MIDNIGHT, site);
  const day = daylightOn(sky, date, site);
  if (day.kind === "noSunrise") {
    const limbs = limbsIn(sky, interval(midnight, utcMs(midnight + DAY_MS)));
    return viewAt(sky, midnight, limbs, site, language, day);
  }
  // Near the poles the Sun can rise just before midnight. The view is about the date asked for.
  const start = utcMs(Math.max(midnight, day.sunrise));
  const whole = limbsIn(sky, interval(day.sunrise, day.nextSunrise));
  const view = viewAt(sky, start, whole, site, language);

  const present = now();
  if (present < midnight || present >= day.sunrise) return view;
  const limbs = limbsIn(sky, interval(present, day.nextSunrise));
  const early = viewAt(sky, present, limbs, site, language);
  // The next sunrise is worth more to a reader than yesterday's.
  return { ...early, sunrise: view.sunrise, sunset: view.sunset };
}

/** The panchangam of a birth: the limbs are those of the moment itself (PAN-007). */
export function dayOfBirth(sky: Sky, at: UtcMs, site: Site, language: Language): DayView {
  const { place, clock } = site;
  const limbs = {
    tithi: [limbAt(sky, "tithi", at)],
    nakshatra: [limbAt(sky, "nakshatra", at)],
    yoga: [limbAt(sky, "yoga", at)],
    karana: [limbAt(sky, "karana", at)],
  };
  const days = daysAt(sky, place, clock, at);
  return dayView({ at, days, limbs, inChennai: inChennai(sky, at, site) }, clock, language);
}

/** `none` says that no Tamil day begins on the date, even if one from before is still running. */
export function viewAt(
  sky: Sky,
  at: UtcMs,
  limbs: DayLimbs,
  site: Site,
  language: Language,
  none?: NoSunrise,
): DayView {
  const { place, clock } = site;
  const found = daysAt(sky, place, clock, at);
  // A day was asked for, not a birth, so no clock error can move it over a sunrise (TIME-006).
  const days = {
    ...found,
    ...(none === undefined ? {} : { tamil: none, differ: false }),
    nearSunrise: null,
  };
  return dayView({ at, days, limbs, inChennai: inChennai(sky, at, site) }, clock, language);
}

function inChennai(sky: Sky, at: UtcMs, { place, clock, inIndia }: Site) {
  return inIndia ? null : chennaiDateIfDifferent(sky, place, clock, at);
}

function limbsIn(sky: Sky, during: Interval): DayLimbs {
  const lists = LIMB_KINDS.map((kind) => [kind, limbsDuring(sky, kind, during)]);
  return Object.fromEntries(lists) as DayLimbs;
}

/** The solar day whose daylight belongs to a date (PAN-001), if the Sun rises then. */
function daylightOn(sky: Sky, date: CivilDate, site: Site): SolarDay | NoSunrise {
  const { place, clock } = site;
  const weekday = WEEKDAYS.indexOf(weekdayOf(date)) + 1;
  const noon = firstInstantOf(date, NOON, site);
  const day = tamilDayAt(sky, place, clock, noon);
  if (day.kind === "noSunrise" || day.vaaram === weekday) return day;
  // At noon the Sun is up almost everywhere. Where clocks run far ahead of it, it rises later.
  const next = tamilDayAt(sky, place, clock, day.nextSunrise);
  if (next.kind === "day" && next.vaaram === weekday) return next;
  // On the first dates of a polar summer or winter, the last day that began is still running.
  return { kind: "noSunrise", sun: noon < day.sunset ? "staysUp" : "staysDown" };
}
