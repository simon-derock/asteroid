import { DEGREE_MAS } from "../units/angle.ts";
import type { Centuries } from "./time-scale.ts";

/**
 * Longitude of the Moon's mean ascending node from the mean equinox of date (node.mean.v1).
 * Source: Meeus, Astronomical Algorithms, 2nd edition, equation 47.7, after Chapront.
 */
export function meanNode(t: Centuries): number {
  const degrees =
    (((-t / 60_616_000 + 1 / 467_441) * t + 0.0020754) * t - 1934.1362891) * t + 125.0445479;
  return degrees * DEGREE_MAS;
}
