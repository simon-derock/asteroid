import type { Body, EarthOrientation, Sky } from "../../src/ephemeris/sky.ts";
import { DEGREE_MAS, FULL_CIRCLE_MAS, wrapMas } from "../../src/units/angle.ts";
import { interval, type UtcMs, utcMs } from "../../src/units/instant.ts";

// A made-up sky for testing logic without data packs. The speeds are realistic and the outer
// planets turn back, but the positions are not true. Never use it for expected real dates.
const DAY = 86_400_000;
const EPOCH = Date.UTC(2000, 0, 1);

// Degrees at the epoch, degrees per day, size of the back-and-forth swing, its period in days.
const MOTION: Record<Exclude<Body, "ketu">, readonly [number, number, number, number]> = {
  sun: [256, 0.9856, 1.9, 365.26],
  moon: [200, 13.1764, 6.3, 27.55],
  mars: [303, 0.524, 38, 779.9],
  mercury: [248, 0.9856, 22, 115.9],
  jupiter: [1, 0.0831, 10.5, 398.9],
  venus: [217, 0.9856, 46, 583.9],
  saturn: [16, 0.0335, 6, 378.1],
  rahu: [101, -0.05295, 0, 1],
};

export function syntheticSky(): Sky {
  const range = interval(utcMs(Date.UTC(1900, 0, 1)), utcMs(Date.UTC(2100, 0, 1)));
  const days = (at: UtcMs): number => {
    if (at < range.start || at >= range.end) throw new RangeError(`outside the sky: ${at}`);
    return (at - EPOCH) / DAY;
  };
  const exact = (body: Body, at: UtcMs): number => {
    const [start, speed, swing, period] = MOTION[body === "ketu" ? "rahu" : body];
    const t = days(at);
    const degrees = start + speed * t + swing * Math.sin((2 * Math.PI * t) / period);
    const mas = (degrees + (body === "ketu" ? 180 : 0)) * DEGREE_MAS;
    return ((mas % FULL_CIRCLE_MAS) + FULL_CIRCLE_MAS) % FULL_CIRCLE_MAS;
  };
  return {
    range,
    exactSiderealLongitude: exact,
    siderealLongitude: (body, at) => wrapMas(exact(body, at)),
    orientation: (at): EarthOrientation => ({
      ayanamsa: wrapMas((23.857 + (50.29 / 3600 / 365.25) * days(at)) * DEGREE_MAS),
      trueObliquity: wrapMas(23.4392 * DEGREE_MAS),
      nutationInLongitude: 0,
      greenwichSiderealTime: wrapMas((99.9678 + 360.98564737 * days(at)) * DEGREE_MAS),
    }),
  };
}
