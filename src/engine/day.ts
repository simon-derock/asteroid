import type { Sky } from "../ephemeris/index.ts";
import {
  chennaiDateIfDifferent,
  daysAt,
  LIMB_KINDS,
  type Limb,
  type LimbKind,
  limbAt,
  limbsDuring,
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
  // Near the poles the Sun can rise just before midnight. The view is about the date asked for.
  const start = utcMs(Math.max(midnight, day?.sunrise ?? midnight));
  const until = day?.nextSunrise ?? utcMs(midnight + DAY_MS);
  const from = day?.sunrise ?? midnight;
  const view = viewAt(sky, start, limbsIn(sky, interval(from, until)), site, language);

  const present = now();
  if (day === undefined || present < midnight || present >= day.sunrise) return view;
  const limbs = limbsIn(sky, interval(present, until));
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

function viewAt(sky: Sky, at: UtcMs, limbs: DayLimbs, site: Site, language: Language): DayView {
  const { place, clock } = site;
  // A day was asked for, not a birth, so no clock error can move it over a sunrise (TIME-006).
  const days = { ...daysAt(sky, place, clock, at), nearSunrise: null };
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
function daylightOn(sky: Sky, date: CivilDate, site: Site): SolarDay | undefined {
  const { place, clock } = site;
  const weekday = WEEKDAYS.indexOf(weekdayOf(date)) + 1;
  // At noon the Sun is up almost everywhere. Where clocks run far ahead of it, it rises later.
  let at = firstInstantOf(date, NOON, site);
  for (let tries = 0; tries < 2; tries++) {
    const day = tamilDayAt(sky, place, clock, at);
    if (day.kind === "noSunrise") return undefined;
    if (day.vaaram === weekday) return day;
    at = day.nextSunrise;
  }
  return undefined;
}
