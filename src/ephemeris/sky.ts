import type { Mas } from "../units/angle.ts";
import type { Interval, UtcMs } from "../units/instant.ts";

export const BODIES = [
  "sun",
  "moon",
  "mars",
  "mercury",
  "jupiter",
  "venus",
  "saturn",
  "rahu",
  "ketu",
] as const;
export type Body = (typeof BODIES)[number];

/** What the Earth is doing at an instant. Used for sunrise and the Lagnam. */
export interface EarthOrientation {
  /** Mean ayanamsa, `ayanamsa.lahiri.v1`. */
  readonly ayanamsa: Mas;
  /** Obliquity of date with nutation. */
  readonly trueObliquity: Mas;
  /** Nutation in longitude. It may be negative, so it is a plain number of milliarcseconds. */
  readonly nutationInLongitude: number;
  /** Apparent sidereal time at Greenwich, as an angle. */
  readonly greenwichSiderealTime: Mas;
}

/**
 * The only way other code learns where anything is.
 * Every method throws a RangeError outside `range` (EPH-005).
 */
export interface Sky {
  readonly range: Interval;
  /** Sidereal longitude in whole milliarcseconds. Use this to decide signs and parts. */
  siderealLongitude(body: Body, at: UtcMs): Mas;
  /** The same longitude before rounding, from 0 up to a full circle. Use this to find crossings. */
  exactSiderealLongitude(body: Body, at: UtcMs): number;
  orientation(at: UtcMs): EarthOrientation;
}
