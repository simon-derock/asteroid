import { MAS_PER_RADIAN } from "./angles.ts";
import { INVERSE_DISTANCE, LATITUDE_SLOPE } from "./orbits.ts";
import type { Centuries } from "./time-scale.ts";

export type Planet = keyof typeof LATITUDE_SLOPE;

// IAU 2015 Resolution B3 (Sun), IAU 2012 Resolution B2 (astronomical unit) and the SI.
const SUN_GM = 1.3271244e20;
const SUN_RADIUS_M = 6.957e8;
const AU_M = 149_597_870_700;
const LIGHT_SPEED = 299_792_458;

/** 2GM / c^2, the strength of the Sun's bending, in milliarcseconds times au. */
const BENDING = ((2 * SUN_GM) / (LIGHT_SPEED ** 2 * AU_M)) * MAS_PER_RADIAN;
const SUN_RADIUS_AU = SUN_RADIUS_M / AU_M;

/**
 * How far the Sun's gravity moves a planet's longitude, in milliarcseconds.
 *
 * Light bends away from the Sun by (2GM / c^2 R) tan(a / 2). R is the distance from the Earth to
 * the Sun, and a the angle between the Earth and the planet as seen from the Sun. This equals the
 * usual vector formula: Kaplan and others (1989), Astronomical Journal 97, 1197.
 *
 * The pack has no distances or latitudes, so the rough orbits in orbits.ts supply them. Vectors
 * start at the Sun, in au: x points away from the Earth, y forward along the ecliptic, z north.
 */
export function deflectionInLongitude(
  planet: Planet,
  longitude: number,
  sunLongitude: number,
  t: Centuries,
): number {
  const cosineOfSun = Math.cos(sunLongitude / MAS_PER_RADIAN);
  const sineOfSun = Math.sin(sunLongitude / MAS_PER_RADIAN);
  const cosine = Math.cos((longitude - sunLongitude) / MAS_PER_RADIAN);
  const sine = Math.sin((longitude - sunLongitude) / MAS_PER_RADIAN);
  const [a, b, c] = INVERSE_DISTANCE.sun;
  const sunDistance = 1 / (a + b * cosineOfSun + c * sineOfSun);
  const side = isNearSide(planet, t) ? -1 : 1;
  const [p, q, r] = INVERSE_DISTANCE[planet];

  // Where the line of sight meets the orbit. The orbit's radius depends on the answer, so start
  // from the planet's direction as we see it. The second pass is close enough.
  let cosineOfPlanet = cosineOfSun * cosine - sineOfSun * sine;
  let sineOfPlanet = sineOfSun * cosine + cosineOfSun * sine;
  let distance = 0;
  let radius = 0;
  let x = 0;
  for (let pass = 0; pass < 2; pass++) {
    radius = 1 / (p + q * cosineOfPlanet + r * sineOfPlanet);
    const half = Math.sqrt(Math.max(0, radius ** 2 - (sunDistance * sine) ** 2));
    distance = sunDistance * cosine + side * half;
    x = distance * cosine - sunDistance;
    const y = distance * sine;
    cosineOfPlanet = (cosineOfSun * x - sineOfSun * y) / radius;
    sineOfPlanet = (sineOfSun * x + cosineOfSun * y) / radius;
  }
  const [i, j, k, l] = LATITUDE_SLOPE[planet];
  const z = radius * ((i + k * t) * cosineOfPlanet + (j + l * t) * sineOfPlanet);

  // With these vectors, tan(a / 2) and the share of the shift that goes along the ecliptic
  // reduce to the expression below. `spread` is 1 / sin^2 of the angle between planet and Sun.
  // EPH-003: its limit at the edge of the disc makes the shift shrink evenly to zero inside.
  const spread = (distance ** 2 + z ** 2) / ((distance * sine) ** 2 + z ** 2);
  const atEdge = (sunDistance / SUN_RADIUS_AU) ** 2;
  const reach = Math.sqrt(radius ** 2 + z ** 2) + x;
  return ((BENDING * sine * reach) / (sunDistance * distance)) * Math.min(spread, atEdge);
}

// Mean longitudes in radians at J2000.0 and per century: IERS Conventions (2010), section 5.7.
const EARTH = [1.753470314, 628.3075849991] as const;
const INNER = {
  mercury: [4.402608842, 2608.7903141574],
  venus: [3.176146697, 1021.3285546211],
} as const;

/**
 * Whether Mercury or Venus is on our side of the Sun, where its light hardly bends.
 * Mean longitudes can be wrong about this near the widest separation, but there the two sides
 * differ by only a few milliarcseconds.
 */
function isNearSide(planet: Planet, t: Centuries): boolean {
  if (planet !== "mercury" && planet !== "venus") return false;
  const [start, perCentury] = INNER[planet];
  const ahead = start - EARTH[0] + (perCentury - EARTH[1]) * t;
  // The line of sight touches a circular orbit where the cosine equals the orbit's radius.
  return Math.cos(ahead) * INVERSE_DISTANCE[planet][0] > 1;
}
