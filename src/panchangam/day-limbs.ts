import type { Sky } from "../ephemeris/sky.ts";
import { interval, utcMs } from "../units/instant.ts";
import type { Place } from "../units/place.ts";
import { type Limb, type LimbKind, limbsDuring } from "./limbs.ts";
import { type SolarDay, sunrisesDuring } from "./sunrise.ts";

/** A limb as it appears in one Tamil day. Its start and end may lie outside that day. */
export interface DayLimb<K extends LimbKind = LimbKind> extends Limb<K> {
  /**
   * How many sunrises it covers in all. A limb with 1 belongs to the day of that sunrise, one with
   * 2 belongs to two days in a row, and one with 0 comes and goes between two sunrises.
   */
  readonly sunrises: number;
}

export type DayLimbs = { readonly [K in LimbKind]: readonly DayLimb<K>[] };

/** Every limb that holds at some time during the day, in order. The first holds at sunrise. */
export function limbsOfDay(sky: Sky, place: Place, day: SolarDay): DayLimbs {
  const during = interval(day.sunrise, day.nextSunrise);
  const limbs = {
    tithi: limbsDuring(sky, "tithi", during),
    nakshatra: limbsDuring(sky, "nakshatra", during),
    yoga: limbsDuring(sky, "yoga", during),
    karana: limbsDuring(sky, "karana", during),
  };
  const all = Object.values(limbs).flat();
  const start = utcMs(Math.min(...all.map((one) => one.start)));
  const end = utcMs(Math.max(...all.map((one) => one.end)));
  const sunrises = sunrisesDuring(sky, place, interval(start, end));

  const counted = <K extends LimbKind>(list: Limb<K>[]): DayLimb<K>[] =>
    list.map((one) => ({
      ...one,
      sunrises: sunrises.filter((at) => at >= one.start && at < one.end).length,
    }));
  return {
    tithi: counted(limbs.tithi),
    nakshatra: counted(limbs.nakshatra),
    yoga: counted(limbs.yoga),
    karana: counted(limbs.karana),
  };
}
