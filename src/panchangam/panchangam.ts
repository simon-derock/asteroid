import type { Sky } from "../ephemeris/sky.ts";
import type { UtcMs } from "../units/instant.ts";
import type { Place } from "../units/place.ts";
import { type Limb, limbAt, type PadaSpan, padaAt } from "./limbs.ts";
import type { NoSunrise } from "./sunrise.ts";
import { type DatedTamilDay, datedTamilDayAt } from "./tamil-date.ts";
import type { LocalClock } from "./tamil-day.ts";

export interface Panchangam {
  readonly tithi: Limb<"tithi">;
  readonly nakshatra: Limb<"nakshatra">;
  readonly pada: PadaSpan;
  readonly yoga: Limb<"yoga">;
  readonly karana: Limb<"karana">;
  readonly day: DatedTamilDay | NoSunrise;
}

/**
 * The panchangam of a moment, such as a birth. The four limbs of the Sun and Moon are those of
 * the moment itself; the weekday and the Tamil date are those of the Tamil day around it.
 */
export function panchangamAt(sky: Sky, place: Place, clock: LocalClock, at: UtcMs): Panchangam {
  return {
    tithi: limbAt(sky, "tithi", at),
    nakshatra: limbAt(sky, "nakshatra", at),
    pada: padaAt(sky, at),
    yoga: limbAt(sky, "yoga", at),
    karana: limbAt(sky, "karana", at),
    day: datedTamilDayAt(sky, place, clock, at),
  };
}
