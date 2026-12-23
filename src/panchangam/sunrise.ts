import type { Sky } from "../ephemeris/sky.ts";
import { DEGREE_MAS, FULL_CIRCLE_MAS, wrapMas } from "../units/angle.ts";
import { firstInstant, type Interval, type UtcMs, utcMs } from "../units/instant.ts";
import type { Place } from "../units/place.ts";
import { firstZero } from "./first-zero.ts";

/** From one sunrise to the next at one place, by `sunrise.v1`. */
export interface SolarDay {
  readonly kind: "day";
  /** The first instant at which the Sun is up. */
  readonly sunrise: UtcMs;
  /** The first instant at which it is down again. */
  readonly sunset: UtcMs;
  readonly nextSunrise: UtcMs;
}

/** Near the poles the Sun can stay up or down for days. Then there is no sunrise to count from. */
export interface NoSunrise {
  readonly kind: "noSunrise";
  readonly sun: "staysUp" | "staysDown";
}

const DAY_MS = 86_400_000;
const HALF_TURN_MS = DAY_MS / 2;
/**
 * Sunrises of neighbouring turns of the Earth are always closer than one and a half turns. If the
 * Sun skips a turn, the two sunrises around the gap are always further apart than that.
 */
const LONGEST_DAY_MS = 1.5 * DAY_MS;

const RADIANS_PER_MAS = (2 * Math.PI) / FULL_CIRCLE_MAS;
/** 34′ of refraction and 16′ for the Sun's radius. Source: SPEC.md section 2, `sunrise.v1`. */
const RISING_ALTITUDE_MAS = -50 * 60_000;
/**
 * Solar parallax in milliarcseconds: how much lower the Sun stands seen from the place than from
 * the Earth's centre, where `Sky` measures. Source: 8.794143″ at 1 au; it varies by 0.15″. It
 * delays sunrise by about 0.6 seconds in Chennai and up to about 2 seconds at 60° of latitude.
 */
const SOLAR_PARALLAX_MAS = 8_794;
const GEOCENTRIC_RISING_ALTITUDE_MAS = RISING_ALTITUDE_MAS + SOLAR_PARALLAX_MAS;
const SIN_RISING = Math.sin(GEOCENTRIC_RISING_ALTITUDE_MAS * RADIANS_PER_MAS);

/**
 * If the Sun is further than this from the horizon halfway between east and west, it does not
 * cross in that half turn. Its declination moves by at most 0.406° a day, so by 0.0018 radians in
 * a quarter turn, and its highest or lowest point cannot differ from the middle by more.
 */
const CLEAR_OF_HORIZON = 0.005;

/** The Tamil day's frame: the last sunrise at or before `at`, its sunset, and the next sunrise. */
export function solarDayAt(sky: Sky, place: Place, at: UtcMs): SolarDay | NoSunrise {
  const sun = sunFrom(sky, place);
  const sunrise = lastSunrise(sun, at);
  if (sunrise === undefined) return withoutSunrise(sun, at);

  const end = utcMs(sunrise + LONGEST_DAY_MS);
  const [sunset, nextSunrise] = horizonCrossings(sun, sunrise, end);
  if (sunset === undefined || nextSunrise === undefined) return withoutSunrise(sun, end);
  return { kind: "day", sunrise, sunset: sunset.at, nextSunrise: nextSunrise.at };
}

/** The sunrises that happen during an interval, its start included and its end not. */
export function sunrisesDuring(sky: Sky, place: Place, during: Interval): UtcMs[] {
  const sun = sunFrom(sky, place);
  return [...horizonCrossings(sun, utcMs(during.start - 1), utcMs(during.end - 1))]
    .filter((crossing) => crossing.rises)
    .map((crossing) => crossing.at);
}

/** The Sun as seen from one place. */
interface Sun {
  /** Positive while the Sun is up and 0 at the moment it rises. Not an angle, but it grows like one. */
  readonly height: (at: UtcMs) => number;
  readonly isUp: (at: UtcMs) => boolean;
  readonly isFalling: (at: UtcMs) => boolean;
  /** Milliseconds since the Sun last stood on the upper meridian, from 0 up to one turn. */
  readonly sinceNoon: (at: UtcMs) => number;
}

function sunFrom(sky: Sky, place: Place): Sun {
  const latitude = place.latitude * DEGREE_MAS * RADIANS_PER_MAS;
  const east = place.longitude * DEGREE_MAS;

  // The Sun's direction on the equator. Its ecliptic latitude, about 1″ at most, is neglected.
  const direction = (at: UtcMs) => {
    const earth = sky.orientation(at);
    const longitude =
      (sky.exactSiderealLongitude("sun", at) + earth.ayanamsa + earth.nutationInLongitude) *
      RADIANS_PER_MAS;
    const obliquity = earth.trueObliquity * RADIANS_PER_MAS;
    return {
      x: Math.cos(longitude),
      y: Math.sin(longitude) * Math.cos(obliquity),
      z: Math.sin(longitude) * Math.sin(obliquity),
      siderealTime: earth.greenwichSiderealTime + east,
    };
  };
  const sinAltitude = (at: UtcMs): number => {
    const { x, y, z, siderealTime } = direction(at);
    const turned = siderealTime * RADIANS_PER_MAS;
    return (
      Math.sin(latitude) * z + Math.cos(latitude) * (x * Math.cos(turned) + y * Math.sin(turned))
    );
  };

  const height = (at: UtcMs) => sinAltitude(at) - SIN_RISING;
  return {
    height,
    isUp: (at) => height(at) >= 0,
    isFalling: (at) => sinAltitude(utcMs(at + 30_000)) < sinAltitude(utcMs(at - 30_000)),
    sinceNoon: (at) => {
      const { x, y, siderealTime } = direction(at);
      const hourAngle = wrapMas(siderealTime - Math.atan2(y, x) / RADIANS_PER_MAS);
      return Math.floor((hourAngle / FULL_CIRCLE_MAS) * DAY_MS);
    },
  };
}

interface Crossing {
  readonly rises: boolean;
  readonly at: UtcMs;
}

function lastSunrise(sun: Sun, at: UtcMs): UtcMs | undefined {
  const from = utcMs(at - LONGEST_DAY_MS);
  for (const [start, end] of halfTurns(sun, from, at).reverse()) {
    for (const crossing of crossingsInHalfTurn(sun, start, end)) {
      if (crossing.rises && crossing.at > from && crossing.at <= at) return crossing.at;
    }
  }
  return undefined;
}

/** Every sunrise and sunset after `from` and up to `to`, in order. Each is found when asked for. */
function* horizonCrossings(sun: Sun, from: UtcMs, to: UtcMs): Generator<Crossing> {
  for (const [start, end] of halfTurns(sun, from, to)) {
    for (const crossing of crossingsInHalfTurn(sun, start, end)) {
      if (crossing.at > from && crossing.at <= to) yield crossing;
    }
  }
}

/**
 * Steps of half a turn, taken when the Sun is due west and due east of the meridian. Between two
 * of them its altitude has one lowest or one highest point, so no crossing can hide.
 */
function halfTurns(sun: Sun, from: UtcMs, to: UtcMs): [start: UtcMs, end: UtcMs][] {
  const sinceQuarter = (sun.sinceNoon(from) + HALF_TURN_MS / 2) % HALF_TURN_MS;
  const steps: [UtcMs, UtcMs][] = [];
  for (let start = from - sinceQuarter; start < to; start += HALF_TURN_MS) {
    steps.push([utcMs(start), utcMs(start + HALF_TURN_MS)]);
  }
  return steps;
}

function* crossingsInHalfTurn(sun: Sun, start: UtcMs, end: UtcMs): Generator<Crossing> {
  const middle = utcMs((start + end) / 2);
  const isUp = sun.isUp(start);
  const height = sun.height(middle);
  const isUpInMiddle = height >= 0;
  if (sun.isUp(end) !== isUp) {
    // One crossing. It is on the side of the middle where the Sun changes.
    if (isUpInMiddle === isUp) yield crossingBetween(sun, middle, end);
    else yield crossingBetween(sun, start, middle);
    return;
  }
  // None or two. Any instant on the other side of the horizon splits the two, and the middle
  // almost always decides. The turning point matters only when the Sun barely sets or rises.
  if (isUpInMiddle === isUp && Math.abs(height) > CLEAR_OF_HORIZON) return;
  const split = isUpInMiddle === isUp ? turningPoint(sun, start, end) : middle;
  if (split === null || sun.isUp(split) === isUp) return;
  yield crossingBetween(sun, start, split);
  yield crossingBetween(sun, split, end);
}

/** Where the Sun is lowest or highest, or null very near a pole, where it only climbs or sinks. */
function turningPoint(sun: Sun, start: UtcMs, end: UtcMs): UtcMs | null {
  const fallsFirst = sun.isFalling(start);
  if (sun.isFalling(end) === fallsFirst) return null;
  return firstInstant((at) => sun.isFalling(at) !== fallsFirst, start, end);
}

function crossingBetween(sun: Sun, before: UtcMs, after: UtcMs): Crossing {
  const rises = sun.isUp(after);
  // Height 0 still counts as up, so a sunset is the first instant below 0, however little.
  const value = rises ? sun.height : (at: UtcMs) => -sun.height(at) - Number.MIN_VALUE;
  return { rises, at: firstZero(value, before, after) };
}

/** What the Sun did instead of rising in the last turn before `end`. */
function withoutSunrise(sun: Sun, end: UtcMs): NoSunrise {
  const noon = utcMs(end - sun.sinceNoon(end));
  return { kind: "noSunrise", sun: sun.isUp(noon) ? "staysUp" : "staysDown" };
}
