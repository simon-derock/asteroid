import { MAS_PER_RADIAN } from "./angles.ts";
import { meanNode } from "./mean-node.ts";
import { NUTATION_TERMS } from "./nutation-terms.ts";
import type { Centuries } from "./time-scale.ts";

/** Milliarcseconds. The caller owns it and it is written over, so that lookups allocate nothing. */
export interface Nutation {
  longitude: number;
  obliquity: number;
}

const COLUMNS = 11;
const TERMS = Float64Array.from(NUTATION_TERMS.flat());
/** The table counts in ten-thousandths of a milliarcsecond. */
const PER_MAS = 10_000;
// IAU 2000B replaces the planets' share by these two averages, in milliarcseconds.
const PLANETS_IN_LONGITUDE = -0.135;
const PLANETS_IN_OBLIQUITY = 0.388;

/** The nodding of the Earth's axis, IAU 2000B. Within 0.003 arcseconds of the full IAU 2000A. */
export function readNutation(t: Centuries, into: Nutation): void {
  // Fundamental arguments at J2000.0 and per century, in arcseconds: Simon et al. (1994).
  const moonAnomaly = radians(485_868.249036 + 1_717_915_923.2178 * t);
  const sunAnomaly = radians(1_287_104.79305 + 129_596_581.0481 * t);
  const moonLatitude = radians(335_779.526232 + 1_739_527_262.8478 * t);
  const elongation = radians(1_072_260.70369 + 1_602_961_601.209 * t);
  const node = meanNode(t) / MAS_PER_RADIAN;

  const term = (index: number): number => TERMS[index] as number;
  let longitude = 0;
  let obliquity = 0;
  // From the smallest term up, which keeps the most digits.
  for (let row = TERMS.length - COLUMNS; row >= 0; row -= COLUMNS) {
    const angle =
      term(row) * moonAnomaly +
      term(row + 1) * sunAnomaly +
      term(row + 2) * moonLatitude +
      term(row + 3) * elongation +
      term(row + 4) * node;
    const sine = Math.sin(angle);
    const cosine = Math.cos(angle);
    longitude += (term(row + 5) + term(row + 6) * t) * sine + term(row + 7) * cosine;
    obliquity += (term(row + 8) + term(row + 9) * t) * cosine + term(row + 10) * sine;
  }
  into.longitude = longitude / PER_MAS + PLANETS_IN_LONGITUDE;
  into.obliquity = obliquity / PER_MAS + PLANETS_IN_OBLIQUITY;
}

function radians(arcseconds: number): number {
  return (arcseconds * 1000) / MAS_PER_RADIAN;
}
