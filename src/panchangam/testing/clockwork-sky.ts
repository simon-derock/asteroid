import type { Body, Sky } from "../../ephemeris/sky.ts";
import { DEGREE_MAS, FULL_CIRCLE_MAS, wrapMas } from "../../units/angle.ts";
import { interval, type UtcMs, utcMs } from "../../units/instant.ts";

// A sky for tests only, simple enough to work out by hand. At longitude 0 the Sun crosses the
// meridian at exactly 12:00 UTC every day, and the Sun and Moon move at constant speeds.

const DAY = 86_400_000;

/** A longitude that is `degrees` at the instant `at` and grows by `perDay` degrees a day. */
export interface Motion {
  readonly at: UtcMs;
  readonly degrees: number;
  readonly perDay: number;
}

export interface Clockwork {
  readonly sun?: Motion;
  readonly moon?: Motion;
  /** 0 keeps the Sun on the equator, so every day at latitude 0 has the same sunrise. */
  readonly obliquity?: number;
}

const START = utcMs(Date.UTC(2000, 0, 1));

export function clockworkSky(clockwork: Clockwork = {}): Sky {
  const sun = clockwork.sun ?? { at: START, degrees: 0, perDay: 1 };
  const moon = clockwork.moon ?? { at: START, degrees: 0, perDay: 13 };
  const range = interval(utcMs(Date.UTC(1899, 10, 11)), utcMs(Date.UTC(2100, 1, 20)));

  const exact = (body: Body, at: UtcMs): number => {
    if (at < range.start || at >= range.end) throw new RangeError(`outside the sky: ${at}`);
    if (body !== "sun" && body !== "moon") throw new Error(`the clockwork has no ${body}`);
    const motion = body === "sun" ? sun : moon;
    const mas = motion.degrees * DEGREE_MAS + (motion.perDay * DEGREE_MAS * (at - motion.at)) / DAY;
    return ((mas % FULL_CIRCLE_MAS) + FULL_CIRCLE_MAS) % FULL_CIRCLE_MAS;
  };

  const obliquity = (clockwork.obliquity ?? 0) * DEGREE_MAS;
  return {
    range,
    exactSiderealLongitude: exact,
    siderealLongitude: (body, at) => wrapMas(exact(body, at)),
    orientation: (at) => {
      const longitude = (2 * Math.PI * exact("sun", at)) / FULL_CIRCLE_MAS;
      const tilt = (2 * Math.PI * obliquity) / FULL_CIRCLE_MAS;
      const rightAscension = Math.atan2(Math.cos(tilt) * Math.sin(longitude), Math.cos(longitude));
      const sinceNoon = ((at - START) / DAY - 0.5) * FULL_CIRCLE_MAS;
      return {
        ayanamsa: wrapMas(0),
        nutationInLongitude: 0,
        trueObliquity: wrapMas(obliquity),
        greenwichSiderealTime: wrapMas(
          (rightAscension / (2 * Math.PI)) * FULL_CIRCLE_MAS + sinceNoon,
        ),
      };
    },
  };
}
