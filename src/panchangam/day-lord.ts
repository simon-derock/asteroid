import type { Body, Sky } from "../ephemeris/sky.ts";
import type { Interval, UtcMs } from "../units/instant.ts";
import type { Place } from "../units/place.ts";
import type { NoSunrise } from "./sunrise.ts";
import { type LocalClock, tamilDayAt, type Vaaram } from "./tamil-day.ts";

/** The lord of a Tamil day, with the half of the day that an instant is in. */
export interface DayLord extends Interval {
  readonly kind: "dayLord";
  readonly lord: Exclude<Body, "rahu" | "ketu">;
  readonly vaaram: Vaaram;
  /** `day` runs from sunrise to sunset and `night` from sunset to the next sunrise. */
  readonly half: "day" | "night";
}

const LORDS = ["sun", "moon", "mars", "mercury", "jupiter", "venus", "saturn"] as const;

/**
 * Whose day it is. Horai, Maandhi and everything else that depends on the lord of the day or the
 * night starts here, so nothing has to look at the calendar's weekday.
 */
export function dayLordAt(
  sky: Sky,
  place: Place,
  clock: LocalClock,
  at: UtcMs,
): DayLord | NoSunrise {
  const day = tamilDayAt(sky, place, clock, at);
  if (day.kind === "noSunrise") return day;
  const lord = LORDS[day.vaaram - 1];
  if (lord === undefined) throw new RangeError(`not a vaaram: ${day.vaaram}`);
  const { vaaram, sunrise, sunset, nextSunrise } = day;
  return at < sunset
    ? { kind: "dayLord", lord, vaaram, half: "day", start: sunrise, end: sunset }
    : { kind: "dayLord", lord, vaaram, half: "night", start: sunset, end: nextSunrise };
}
