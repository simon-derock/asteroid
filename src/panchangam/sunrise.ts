import type { Sky } from "../ephemeris/sky.ts";
import { DEGREE_MAS, FULL_CIRCLE_MAS, wrapMas } from "../units/angle.ts";
import { firstInstant, type Interval, type UtcMs, utcMs } from "../units/instant.ts";
import type { Place } from "../units/place.ts";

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

/** The Tamil day's frame: the last sunrise at or before `at`, its sunset, and the next sunrise. */
export function solarDayAt(sky: Sky, place: Place, at: UtcMs): SolarDay | NoSunrise {
  const sun = sunFrom(sky, place);
  const past = horizonCrossings(sun, utcMs(at - LONGEST_DAY_MS), at);
  const sunrise = past.findLast((crossing) => crossing.rises)?.at;
  if (sunrise === undefined) return withoutSunrise(sun, at);

  const end = utcMs(sunrise + LONGEST_DAY_MS);
  const [sunset, nextSunrise] = horizonCrossings(sun, sunrise, end);
  if (sunset === undefined || nextSunrise === undefined) return withoutSunrise(sun, end);
  return { kind: "day", sunrise, sunset: sunset.at, nextSunrise: nextSunrise.at };
}

/** The sunrises that happen during an interval, its start included and its end not. */
export function sunrisesDuring(sky: Sky, place: Place, during: Interval): UtcMs[] {
  const sun = sunFrom(sky, place);
  return horizonCrossings(sun, utcMs(during.start - 1), utcMs(during.end - 1))
    .filter((crossing) => crossing.rises)
    .map((crossing) => crossing.at);
}

/** The Sun as seen from one place. */
interface Sun {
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

  return {
    isUp: (at) => sinAltitude(at) >= SIN_RISING,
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

/** Every sunrise and sunset after `from` and up to `to`, in order. */
function horizonCrossings(sun: Sun, from: UtcMs, to: UtcMs): Crossing[] {
  // Steps of half a turn, taken when the Sun is due west and due east of the meridian. Between
  // two of them its altitude has one lowest or one highest point, so no crossing can hide.
  const sinceQuarter = (sun.sinceNoon(from) + HALF_TURN_MS / 2) % HALF_TURN_MS;
  const found: Crossing[] = [];
  for (let start = from - sinceQuarter; start < to; start += HALF_TURN_MS) {
    found.push(...crossingsInHalfTurn(sun, utcMs(start), utcMs(start + HALF_TURN_MS)));
  }
  return found.filter((crossing) => crossing.at > from && crossing.at <= to);
}

function crossingsInHalfTurn(sun: Sun, start: UtcMs, end: UtcMs): Crossing[] {
  if (sun.isUp(start) !== sun.isUp(end)) return [crossingBetween(sun, start, end)];
  const turning = turningPoint(sun, start, end);
  if (turning === null || sun.isUp(turning) === sun.isUp(start)) return [];
  return [crossingBetween(sun, start, turning), crossingBetween(sun, turning, end)];
}

/** Where the Sun is lowest or highest, or null very near a pole, where it only climbs or sinks. */
function turningPoint(sun: Sun, start: UtcMs, end: UtcMs): UtcMs | null {
  const fallsFirst = sun.isFalling(start);
  if (sun.isFalling(end) === fallsFirst) return null;
  return firstInstant((at) => sun.isFalling(at) !== fallsFirst, start, end);
}

function crossingBetween(sun: Sun, before: UtcMs, after: UtcMs): Crossing {
  const rises = sun.isUp(after);
  return { rises, at: firstInstant((at) => sun.isUp(at) === rises, before, after) };
}

/** What the Sun did instead of rising in the last turn before `end`. */
function withoutSunrise(sun: Sun, end: UtcMs): NoSunrise {
  const noon = utcMs(end - sun.sinceNoon(end));
  return { kind: "noSunrise", sun: sun.isUp(noon) ? "staysUp" : "staysDown" };
}
