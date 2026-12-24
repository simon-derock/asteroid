import type { EarthOrientation, Sky } from "../ephemeris/sky.ts";
import { DEGREE_MAS, type Mas, wrapMas } from "../units/angle.ts";
import type { UtcMs } from "../units/instant.ts";
import type { Place } from "../units/place.ts";

/**
 * The sidereal longitude rising in the east. Inside the polar circles parts of the ecliptic never
 * rise, others rise backwards, and twice a day the rising point jumps to the opposite sign. No
 * number is given there.
 */
export type Lagnam =
  { readonly kind: "rising"; readonly longitude: Mas } | { readonly kind: "polar" };

const RADIANS_PER_DEGREE = Math.PI / 180;
const RADIANS_PER_MAS = RADIANS_PER_DEGREE / DEGREE_MAS;

// The polar circle moves with the obliquity, by far less than this in a day. Treating this narrow
// band as polar keeps the Lagnam defined for the whole day around any instant where it is given.
const POLAR_MARGIN_DEGREES = 0.001;

export function lagnamAt(sky: Sky, place: Place, at: UtcMs): Lagnam {
  const earth = sky.orientation(at);
  const polarCircle = 90 - earth.trueObliquity / DEGREE_MAS;
  if (Math.abs(place.latitude) >= polarCircle - POLAR_MARGIN_DEGREES) return { kind: "polar" };
  return { kind: "rising", longitude: risingLongitude(earth, place) };
}

/**
 * The rising point, for a place outside the polar circles.
 *
 * With local sidereal time θ, obliquity ε and latitude φ, the ecliptic point λ is on the horizon
 * when cos λ cos θ + sin λ (cos ε sin θ + tan φ sin ε) = 0. That gives two opposite points. The one
 * returned here is east of the meridian when cos ε + tan φ sin ε sin θ > 0, which is always true
 * outside the polar circles, north and south.
 */
export function risingLongitude(earth: EarthOrientation, place: Place): Mas {
  const siderealTime =
    earth.greenwichSiderealTime * RADIANS_PER_MAS + place.longitude * RADIANS_PER_DEGREE;
  const obliquity = earth.trueObliquity * RADIANS_PER_MAS;
  const slope = Math.tan(place.latitude * RADIANS_PER_DEGREE);
  const tropical = Math.atan2(
    Math.cos(siderealTime),
    -(Math.cos(obliquity) * Math.sin(siderealTime) + slope * Math.sin(obliquity)),
  );
  return wrapMas(tropical / RADIANS_PER_MAS - earth.ayanamsa - earth.nutationInLongitude);
}
