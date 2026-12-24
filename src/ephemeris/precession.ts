import { DEGREE_MAS } from "../units/angle.ts";
import { type Centuries, centuriesSinceJ2000, DAY_MS, J2000_MS, type TtMs } from "./time-scale.ts";

// IAU 2006 precession and obliquity: Capitaine, Wallace and Chapront (2003), Astronomy and
// Astrophysics 412, 567-586, equations 37 and 39. Milliarcseconds, for centuries from J2000.0.

/** How far the equinox has moved back along the ecliptic since J2000.0. */
function generalPrecession(t: Centuries): number {
  return ((((-0.0000383 * t - 0.023857) * t + 0.07964) * t + 1105.4348) * t + 5_028_796.195) * t;
}

/** The tilt of the Earth's axis without nutation. */
export function meanObliquity(t: Centuries): number {
  return (
    ((((-0.0000434 * t - 0.000576) * t + 2.0034) * t - 0.1831) * t - 46_836.769) * t + 84_381_406
  );
}

// ayanamsa.lahiri.v1, SPEC.md section 2.
const LAHIRI_EPOCH = centuriesSinceJ2000((J2000_MS + (2_435_553.5 - 2_451_545) * DAY_MS) as TtMs);
const LAHIRI_AT_EPOCH = 23.245524743 * DEGREE_MAS - generalPrecession(LAHIRI_EPOCH);

/** From the mean equinox of date to the start of Mesham, without nutation. */
export function meanAyanamsa(t: Centuries): number {
  return LAHIRI_AT_EPOCH + generalPrecession(t);
}
