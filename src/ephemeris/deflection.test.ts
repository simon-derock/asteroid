import * as fc from "fast-check";
import { expect, it } from "vitest";
import { DEGREE_MAS } from "../units/angle.ts";
import { deflectionInLongitude, type Planet } from "./deflection.ts";
import type { Centuries } from "./time-scale.ts";

const PLANETS: Planet[] = ["mercury", "venus", "mars", "jupiter", "saturn"];
const OUTER: Planet[] = ["mars", "jupiter", "saturn"];
const now = 0.2698 as Centuries;

const anyPlanet = fc.constantFrom(...PLANETS);
const anySun = fc.double({ min: 0, max: 360, noNaN: true });
const anyTime = fc.double({ min: -1, max: 1, noNaN: true }).map((t) => t as Centuries);

/** Milliarcseconds of shift for a planet `ahead` degrees ahead of the Sun. */
function shift(planet: Planet, sun: number, ahead: number, t = now): number {
  return deflectionInLongitude(planet, (sun + ahead) * DEGREE_MAS, sun * DEGREE_MAS, t);
}

it("EPH-003 never moves a planet by more than the 1.75 arcseconds of a star at the Sun's edge", async () => {
  const anyGap = fc.double({ min: -47, max: 47, noNaN: true });
  await fc.assert(
    fc.property(anyPlanet, anySun, anyGap, anyTime, (planet, sun, ahead, t) => {
      // The Earth can be 1.7% closer to the Sun than 1 au, and 1.751 is for a distance of 1 au.
      expect(Math.abs(shift(planet, sun, ahead, t))).toBeLessThan(1751 * 1.001);
    }),
    { numRuns: 2000 },
  );
});

it("EPH-003 moves an outer planet away from the Sun, on both sides of it", async () => {
  const anyGap = fc.double({ min: 0.001, max: 179.9, noNaN: true });
  await fc.assert(
    fc.property(fc.constantFrom(...OUTER), anySun, anyGap, (planet, sun, ahead) => {
      expect(shift(planet, sun, ahead)).toBeGreaterThan(0);
      expect(shift(planet, sun, -ahead)).toBeLessThan(0);
    }),
  );
});

it("EPH-003 moves a planet in line with the Sun by nothing", () => {
  for (const planet of PLANETS) expect(shift(planet, 100, 0)).toBeCloseTo(0, 6);
  for (const planet of OUTER) expect(shift(planet, 100, 180)).toBeCloseTo(0, 6);
});

it("EPH-003 fades smoothly behind the disc instead of growing without limit", () => {
  // Jupiter crosses the ecliptic near this longitude, so it passes almost behind the centre.
  const sun = 100.6;
  const steps = Array.from({ length: 1001 }, (_, i) => shift("jupiter", sun, i / 1000));
  const jumps = steps.slice(1).map((value, i) => Math.abs(value - (steps[i] as number)));
  expect(Math.max(...jumps)).toBeLessThan(10);
  const strongest = steps.indexOf(Math.max(...steps)) / 1000;
  expect(strongest).toBeGreaterThan(0.25);
  expect(strongest).toBeLessThan(0.28);
  // 1.751 arcseconds for a star, less because Jupiter is 5.17 au from the Sun and we are at 0.983.
  expect(Math.abs(Math.max(...steps) - 1751 / (1 + 0.983 / 5.17))).toBeLessThan(10);
});

it("EPH-003 hardly moves Mercury and Venus when they are between us and the Sun", () => {
  // Venus passed in front of the Sun on 2012-06-06, and Mercury on 2019-11-11.
  const transits = [
    ["venus", 75.75, 0.1243],
    ["mercury", 228.9, 0.1986],
  ] as const;
  for (const [planet, sun, t] of transits) {
    expect(Math.abs(shift(planet, sun, 0.2, t as Centuries))).toBeLessThan(1);
  }
});
