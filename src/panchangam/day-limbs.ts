import type { Sky } from "../ephemeris/sky.ts";
import { interval } from "../units/instant.ts";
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
  const list = <K extends LimbKind>(limb: K): DayLimb<K>[] => {
    const limbs = limbsDuring(sky, limb, during);
    return limbs.map((one) => ({ ...one, sunrises: sunrisesDuring(sky, place, one).length }));
  };
  return {
    tithi: list("tithi"),
    nakshatra: list("nakshatra"),
    yoga: list("yoga"),
    karana: list("karana"),
  };
}
