import { lagnamAt, vargaSign } from "../chart/index.ts";
import type { Sky } from "../ephemeris/index.ts";
import {
  type LocalClock,
  limbNumberAt,
  limbsDuring,
  sunrisesDuring,
  tamilDayAt,
} from "../panchangam/index.ts";
import type { Limb, MomentSources } from "../rules/index.ts";
import type { Mas } from "../units/angle.ts";
import { type Interval, type UtcMs, utcMs } from "../units/instant.ts";
import type { Place } from "../units/place.ts";
import type { LimbStay, SearchSources } from "./readers.ts";
import { SkyIndex } from "./sky-index.ts";

const DAY = 86_400_000;

/** The place where a search or a chart is judged, with the clock that names its days. */
export interface Here {
  readonly place: Place;
  readonly clock: LocalClock;
}

/** One object for the evaluator and the solver, so both see the same sky (RULE-007). */
export type Sources = SearchSources & MomentSources;

/** Make this once for each sky and keep it: it remembers what it has worked out. */
export function openIndex(sky: Sky): SkyIndex {
  return new SkyIndex(sky, vargaSign);
}

/**
 * Joins the index with a place. It costs nothing, so a new place needs only a new call.
 * Without a place, or inside the polar circles, there is no `lagnamAt`. Check `needsPlace` first.
 */
export function sourcesAt(index: SkyIndex, here?: Here): Sources {
  const { sky, signIn } = index;
  const rising = here && risingAt(sky, here.place);
  return {
    index,
    sky,
    signIn,
    limbStays: (limb, within) => limbStays(sky, here, limb, within),
    limbAt: (limb, at) => {
      if (limb !== "vaaram") return limbNumberAt(sky, limb, at);
      const day = tamilDayAt(sky, ...knownHere(here), at);
      return day.kind === "noSunrise" ? undefined : day.vaaram;
    },
    ...(rising === undefined ? {} : { lagnamAt: rising }),
  };
}

function risingAt(sky: Sky, place: Place): ((at: UtcMs) => Mas) | undefined {
  // The polar circles move by a few hundredths of a degree in 200 years, so look at both ends.
  const ends = [sky.range.start, utcMs(sky.range.end - 1)];
  if (ends.some((at) => lagnamAt(sky, place, at).kind === "polar")) return undefined;
  return (at) => {
    const lagnam = lagnamAt(sky, place, at);
    if (lagnam.kind === "polar") throw new RangeError("no Lagnam inside the polar circles");
    return lagnam.longitude;
  };
}

function limbStays(
  sky: Sky,
  here: Here | undefined,
  limb: Limb,
  within: Interval,
): readonly LimbStay[] {
  if (limb !== "vaaram") {
    return limbsDuring(sky, limb, within).map(({ start, end, number }) => ({
      start,
      end,
      value: number,
    }));
  }
  const [place, clock] = knownHere(here);
  const stays: LimbStay[] = [];
  let at = within.start;
  while (at < within.end) {
    const day = tamilDayAt(sky, place, clock, at);
    if (day.kind === "day") {
      stays.push({ start: day.sunrise, end: day.nextSunrise, value: day.vaaram });
      at = day.nextSunrise;
      continue;
    }
    // Near the poles: go on to the next sunrise, however many days away it is.
    const end = utcMs(Math.min(at + DAY, within.end) + 1);
    const [sunrise] = sunrisesDuring(sky, place, { start: utcMs(at + 1), end });
    at = sunrise ?? end;
  }
  return stays;
}

function knownHere(here: Here | undefined): [Place, LocalClock] {
  if (here === undefined) throw new Error("the weekday needs a place");
  return [here.place, here.clock];
}
