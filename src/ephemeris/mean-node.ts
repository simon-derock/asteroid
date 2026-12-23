import type { Centuries } from "./time-scale.ts";

/**
 * Mean longitude of the Moon's ascending node, from the mean equinox of date (node.mean.v1), in
 * milliarcseconds. Source: IERS Conventions (2010), section 5.7, after Simon and others (1994).
 */
export function meanNode(t: Centuries): number {
  return (((-0.05939 * t + 7.702) * t + 7472.2) * t - 6_962_890_543.1) * t + 450_160_398.036;
}
