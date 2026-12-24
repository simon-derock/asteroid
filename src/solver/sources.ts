import { lagnamAt, vargaSign } from "../chart/index.ts";
import type { Sky } from "../ephemeris/index.ts";
import {
  type LocalClock,
  limbNumberAt,
  limbsDuring,
  type SolarDay,
  solarDayAt,
  sunrisesDuring,
  tamilDateOf,
  tamilDayAt,
} from "../panchangam/index.ts";
import type { Limb, MomentSources, Owner } from "../rules/index.ts";
import { type Mas, signOf } from "../units/angle.ts";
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
 * Joins the index with a place. It costs little, so a new place needs only a new call.
 * `owner` is the Moon at a person's birth: see `ownerFromMoon` and `ownerFromNakshatra`.
 * Without a place, or inside the polar circles, there is no `lagnamAt`. Ask `missingInputs` first.
 */
export function sourcesAt(index: SkyIndex, here?: Here, owner?: Owner): Sources {
  const { sky, signIn } = index;
  const rising = here && risingAt(index, here.place);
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
    ...(here === undefined ? {} : daySources(sky, here.place)),
    ...(owner === undefined ? {} : { owner }),
  };
}

/** So many places keep what is known about their Lagnam. The one used longest ago goes first. */
const PLACES_KEPT = 4;
const places = new WeakMap<SkyIndex, Map<string, Rising>>();
type Rising = ((at: UtcMs) => Mas) | undefined;

/** The same function for the same place, because the index keeps the Lagnam's windows by it. */
function risingAt(index: SkyIndex, place: Place): Rising {
  let known = places.get(index);
  if (known === undefined) {
    known = new Map();
    places.set(index, known);
  }
  const key = `${place.latitude} ${place.longitude}`;
  const rising = known.has(key) ? known.get(key) : lagnamOf(index.sky, place);
  known.delete(key);
  known.set(key, rising);
  for (const oldest of known.keys()) {
    if (known.size <= PLACES_KEPT) break;
    known.delete(oldest);
  }
  return rising;
}

function lagnamOf(sky: Sky, place: Place): Rising {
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
  return [...daysDuring(sky, place, within)].map(({ sunrise, nextSunrise }) => {
    const day = tamilDayAt(sky, place, clock, sunrise);
    if (day.kind === "noSunrise") throw new Error("a day that has a sunrise has none");
    return { start: sunrise, end: nextSunrise, value: day.vaaram };
  });
}

/** Every day from sunrise to sunrise that touches `within`. Polar nights leave a gap. */
function* daysDuring(sky: Sky, place: Place, within: Interval): Generator<SolarDay, void> {
  let at = within.start;
  while (at < within.end) {
    const day = solarDayAt(sky, place, at);
    if (day.kind === "day") {
      yield day;
      at = day.nextSunrise;
      continue;
    }
    // Go on to the next sunrise, however many days away it is.
    const end = utcMs(Math.min(at + DAY, within.end) + 1);
    const [sunrise] = sunrisesDuring(sky, place, { start: utcMs(at + 1), end });
    at = sunrise ?? end;
  }
}

function daySources(
  sky: Sky,
  place: Place,
): Required<Pick<Sources, "dayPartAt" | "dayPartStays" | "tamilDateAt" | "tamilDayStays">> {
  return {
    dayPartAt: (at) => {
      const day = solarDayAt(sky, place, at);
      if (day.kind === "noSunrise" || at >= day.sunset) return undefined;
      return Math.floor(((at - day.sunrise) * 8) / (day.sunset - day.sunrise)) + 1;
    },
    dayPartStays: (within) => [...daysDuring(sky, place, within)].flatMap(partsOfDay),
    tamilDateAt: (at) => {
      const day = solarDayAt(sky, place, at);
      if (day.kind === "noSunrise") return undefined;
      const date = tamilDateOf(sky, place, day);
      return date.kind === "noSunrise" ? undefined : date;
    },
    tamilDayStays: (month, within) => tamilDays(sky, place, month, within),
  };
}

/** Eight equal parts, each starting on the first millisecond that belongs to it. */
function partsOfDay({ sunrise, sunset }: SolarDay): readonly LimbStay[] {
  const border = (part: number): UtcMs =>
    utcMs(sunrise + Math.ceil(((sunset - sunrise) * part) / 8));
  return Array.from({ length: 8 }, (_, part) => ({
    start: border(part),
    end: border(part + 1),
    value: part + 1,
  }));
}

function tamilDays(sky: Sky, place: Place, month: number, within: Interval): readonly LimbStay[] {
  const stays: LimbStay[] = [];
  let at = within.start;
  while (at < within.end) {
    if (isFarFromMonth(sky, month, at)) {
      at = utcMs(at + DAY);
      continue;
    }
    const end = utcMs(Math.min(at + 1, within.end));
    const [day] = daysDuring(sky, place, { start: at, end });
    at = day?.nextSunrise ?? utcMs(at + DAY / 4);
    if (day === undefined) continue;
    const date = tamilDateOf(sky, place, day);
    if (date.kind === "noSunrise" || date.month !== month) continue;
    stays.push({ start: day.sunrise, end: day.nextSunrise, value: date.day });
  }
  return stays;
}

/**
 * The month is the Sun's sign at sunset. The days that touch the 24 hours from `at` have theirs
 * from 1.5 days before to 2.5 days after, and the Sun stays in a sign for more than 29 days. So
 * two quick looks tell for most of the year that no sunrise has to be worked out.
 */
function isFarFromMonth(sky: Sky, month: number, at: UtcMs): boolean {
  const { start, end } = sky.range;
  const before = utcMs(Math.max(at - 1.5 * DAY, start));
  const after = utcMs(Math.min(at + 2.5 * DAY, end - 1));
  return [before, after].every((when) => signOf(sky.siderealLongitude("sun", when)) !== month);
}

function knownHere(here: Here | undefined): [Place, LocalClock] {
  if (here === undefined) throw new Error("the weekday needs a place");
  return [here.place, here.clock];
}
