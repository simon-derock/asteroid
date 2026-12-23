import { FULL_CIRCLE_MAS } from "../units/angle.ts";
import type { UtcMs } from "../units/instant.ts";
import { MAS_PER_RADIAN } from "./angles.ts";
import { meanNode } from "./mean-node.ts";
import { type Centuries, DAY_MS, J2000_MS } from "./time-scale.ts";

/**
 * Apparent sidereal time at Greenwich in milliarcseconds, not wrapped.
 * The first argument turns the Earth and the second moves the equinox (TIME-004).
 */
export function greenwichSiderealTime(
  ut1: UtcMs,
  t: Centuries,
  nutationInLongitude: number,
  trueObliquity: number,
): number {
  // Whole turns are dropped first, because they would use up the digits that matter.
  const days = (ut1 - J2000_MS) / DAY_MS;
  const turns = (days % 1) + 0.779057273264 + 0.00273781191135448 * days;
  return (
    turns * FULL_CIRCLE_MAS +
    precessionInRightAscension(t) +
    nutationInLongitude * Math.cos(trueObliquity / MAS_PER_RADIAN) +
    smallTerms(t)
  );
}

// The Earth rotation angle above is IAU 2000 Resolution B1.8.
// The next two are from Capitaine, Wallace and Chapront (2003), equation 42, and from the
// IERS Conventions (2010), table 5.2e, of which only the terms above 0.00001 arcseconds are kept.

function precessionInRightAscension(t: Centuries): number {
  return (
    ((((-0.0000368 * t - 0.029956) * t - 0.00044) * t + 1391.5817) * t + 4_612_156.534) * t + 14.506
  );
}

function smallTerms(t: Centuries): number {
  const node = meanNode(t) / MAS_PER_RADIAN;
  return 2.64096 * Math.sin(node) + 0.06352 * Math.sin(2 * node);
}
