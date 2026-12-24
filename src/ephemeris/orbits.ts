// Written by tools/ephemeris/build_tables.py. Do not edit.

// Orbit shapes for the light deflection formula, fitted to JPL DE440s over the range of the pack.
// They are good to about 1% in distance and 8 arcseconds in latitude. Positions never use them.
// L is the longitude as seen from the Sun, from the mean equinox of date.

/**
 * 1 / distance from the Sun along the ecliptic, in au = a + b cos L + c sin L.
 * The row for the Sun gives its distance from the Earth, L being its longitude as we see it.
 */
export const INVERSE_DISTANCE = {
  sun: [1.0002784, 0.003741, -0.0162865],
  mercury: [2.707524, 0.1209215, 0.5433935],
  venus: [1.3837692, -0.0062153, 0.00701],
  mars: [0.6622487, 0.0565274, -0.0250956],
  jupiter: [0.1926784, 0.0090201, 0.0023636],
  saturn: [0.1051814, -0.0002455, 0.0057048],
} as const;

/** Height above the ecliptic / distance along it = (a + c T) cos L + (b + d T) sin L. */
export const LATITUDE_SLOPE = {
  mercury: [-0.0917792, 0.0816831, -0.0017151, -0.0018786],
  venus: [-0.0577192, 0.0136654, -0.0002319, -0.0009036],
  mars: [-0.0245779, 0.0209481, -0.0002742, -0.0003381],
  jupiter: [-0.0223862, -0.004139, 0.0001728, -0.0003914],
  saturn: [-0.0397727, -0.0174244, 0.0003128, -0.0005599],
} as const;
