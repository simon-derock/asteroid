import type { Sky } from "../../ephemeris/sky.ts";
import {
  FULL_CIRCLE_MAS,
  type Mas,
  NAKSHATRA_MAS,
  SIGN_MAS,
  type Sign,
  sign,
  signOf,
  wrapMas,
} from "../../units/angle.ts";
import { firstInstant, type Interval, type UtcMs, utcMs } from "../../units/instant.ts";
import type { Chart, Limb } from "../condition.ts";
import type { MonthDay } from "../moment.ts";

// Small, slow versions of what src/chart and src/panchangam provide. Tests only.

/** D1, D9 and D10 straight from the table in SPEC.md section 7.1. */
export function signIn(chart: Chart, longitude: Mas): Sign {
  const own = signOf(longitude);
  const inSign = longitude % SIGN_MAS;
  const odd = own % 2 === 1;
  const forward = (from: number, steps: number): Sign => sign(((from - 1 + steps) % 12) + 1);
  switch (chart) {
    case "D1":
      return own;
    case "D9": {
      const quality = (["movable", "fixed", "dual"] as const)[(own - 1) % 3];
      const start = quality === "movable" ? own : forward(own, quality === "fixed" ? 8 : 4);
      return forward(start, Math.floor((inSign * 9) / SIGN_MAS));
    }
    case "D10":
      return forward(odd ? own : forward(own, 8), Math.floor((inSign * 10) / SIGN_MAS));
  }
}

const TITHI_MAS = 43_200_000;
const KARANA_MAS = 21_600_000;
const HOUR = 3_600_000;

/** Every sunrise is at 00:30 UTC here, so this is no real place. `day` is the length of a day. */
export function limbAt(sky: Sky, day = 24 * HOUR): (limb: Limb, at: UtcMs) => number {
  return (limb, at) => {
    if (limb === "vaaram") {
      const sunrises = Math.floor((at - day / 48) / day);
      // Day 0 is Thursday, 1970-01-01, and vaaram 1 is Sunday.
      return ((((sunrises + 4) % 7) + 7) % 7) + 1;
    }
    const sun = sky.exactSiderealLongitude("sun", at);
    const moon = sky.exactSiderealLongitude("moon", at);
    switch (limb) {
      case "tithi":
        return Math.floor(wrapMas(moon - sun) / TITHI_MAS) + 1;
      case "karana":
        return Math.floor(wrapMas(moon - sun) / KARANA_MAS) + 1;
      case "yoga":
        return Math.floor(wrapMas(moon + sun) / NAKSHATRA_MAS) + 1;
      case "nakshatra":
        return Math.floor(wrapMas(moon) / NAKSHATRA_MAS) + 1;
    }
  };
}

export interface LimbStay extends Interval {
  readonly value: number;
}

/** Steps through `within` and refines every change. No limb changes twice in an eighth of a day. */
export function limbStays(
  sky: Sky,
  day = 24 * HOUR,
): (limb: Limb, within: Interval) => readonly LimbStay[] {
  const valueAt = limbAt(sky, day);
  return (limb, within) => staysOf((at) => valueAt(limb, at), day / 8, within);
}

export function staysOf(
  valueAt: (at: UtcMs) => number,
  step: number,
  within: Interval,
): readonly LimbStay[] {
  const stays: LimbStay[] = [];
  let start = within.start;
  let at = within.start;
  let value = valueAt(start);
  while (at < within.end - 1) {
    const next = utcMs(Math.min(Math.floor(at + step), within.end - 1));
    if (valueAt(next) !== value) {
      const change = firstInstant((when) => valueAt(when) !== value, at, next);
      stays.push({ start, end: change, value });
      start = change;
      value = valueAt(change);
    }
    at = next;
  }
  stays.push({ start, end: within.end, value });
  return stays;
}

/** With the same sunrise at 00:30 UTC, and sunset half a day later. */
export function dayPartAt(day = 24 * HOUR): (at: UtcMs) => number | undefined {
  return (at) => {
    const sinceSunrise = (((at - day / 48) % day) + day) % day;
    return sinceSunrise < day / 2 ? Math.floor((sinceSunrise * 16) / day) + 1 : undefined;
  };
}

/** Counts back, day by day, to the last sunset at which the Sun was in another sign. */
export function tamilDateAt(sky: Sky, day = 24 * HOUR): (at: UtcMs) => MonthDay | undefined {
  const monthOn = (number: number): number => {
    const sunset = Math.max(Math.ceil(number * day + day / 48 + day / 2), sky.range.start);
    return signOf(sky.siderealLongitude("sun", utcMs(Math.min(sunset, sky.range.end - 1))));
  };
  const known = new Map<number, MonthDay>();
  return (at) => {
    const today = Math.floor((at - day / 48) / day);
    let date = known.get(today);
    if (date === undefined) {
      const month = monthOn(today);
      let first = today;
      while (first > today - 40 && monthOn(first - 1) === month) first -= 1;
      date = { month, day: today - first + 1 };
      known.set(today, date);
    }
    return date;
  };
}

/** The rising point from the usual formula, for a latitude and longitude in degrees. */
export function lagnamAt(sky: Sky, latitude: number, east: number): (at: UtcMs) => Mas {
  const radians = (mas: number): number => (mas / FULL_CIRCLE_MAS) * 2 * Math.PI;
  const phi = (latitude * Math.PI) / 180;
  return (at) => {
    const earth = sky.orientation(at);
    const obliquity = radians(earth.trueObliquity);
    const sidereal = radians(earth.greenwichSiderealTime) + (east * Math.PI) / 180;
    const tropical = Math.atan2(
      Math.cos(sidereal),
      -(Math.sin(sidereal) * Math.cos(obliquity) + Math.tan(phi) * Math.sin(obliquity)),
    );
    const mas = (tropical / (2 * Math.PI)) * FULL_CIRCLE_MAS;
    return wrapMas(mas - earth.nutationInLongitude - earth.ayanamsa);
  };
}
