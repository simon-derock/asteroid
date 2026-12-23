import { expect, it } from "vitest";
import { DEGREE_MAS, FULL_CIRCLE_MAS } from "../units/angle.ts";
import { utcMs } from "../units/instant.ts";
import { meanNode } from "./mean-node.ts";
import { readNutation } from "./nutation.ts";
import { meanAyanamsa, meanObliquity } from "./precession.ts";
import { greenwichSiderealTime } from "./sidereal-time.ts";
import { type Centuries, centuriesSinceJ2000, J2000_MS, type TtMs } from "./time-scale.ts";

// Worked examples from Meeus, Astronomical Algorithms, 2nd edition. They use the IAU 1980 nutation
// and the IAU 1976 precession. The newer models differ from those by up to 0.05 arcseconds in 1987.
const EXAMPLE = Date.UTC(1987, 3, 10);
const example = centuriesSinceJ2000(EXAMPLE as TtMs);

function nutationAt(t: Centuries): { longitude: number; obliquity: number } {
  const nutation = { longitude: 0, obliquity: 0 };
  readNutation(t, nutation);
  return nutation;
}

/** Milliarcseconds of an angle given in hours, minutes and seconds. */
function hours(h: number, m: number, s: number): number {
  return (h * 3600 + m * 60 + s) * 15_000;
}

function insideTurn(mas: number): number {
  return ((mas % FULL_CIRCLE_MAS) + FULL_CIRCLE_MAS) % FULL_CIRCLE_MAS;
}

it("CHART-001 nutation matches the published example 22.a to 0.05 arcseconds", () => {
  const { longitude, obliquity } = nutationAt(example);
  expect(Math.abs(longitude - -3788)).toBeLessThan(50);
  expect(Math.abs(obliquity - 9443)).toBeLessThan(50);
});

it("CHART-001 obliquity matches the published example 22.a to 0.05 arcseconds", () => {
  const expected = 23 * DEGREE_MAS + 26 * 60_000 + 27_407;
  expect(Math.abs(meanObliquity(example) - expected)).toBeLessThan(50);
});

it("CHART-001 sidereal time matches the published example 12.a to 0.1 arcseconds", () => {
  const { longitude, obliquity } = nutationAt(example);
  const tilt = meanObliquity(example) + obliquity;
  const mean = greenwichSiderealTime(utcMs(EXAMPLE), example, 0, tilt);
  const apparent = greenwichSiderealTime(utcMs(EXAMPLE), example, longitude, tilt);
  expect(Math.abs(insideTurn(mean) - hours(13, 10, 46.3668))).toBeLessThan(100);
  expect(Math.abs(insideTurn(apparent) - hours(13, 10, 46.1351))).toBeLessThan(100);
});

it("CHART-001 the Earth turns once in 86,164.0989 seconds, the stellar day of the IERS", () => {
  const at = (ms: number) =>
    greenwichSiderealTime(utcMs(J2000_MS + ms), 0 as Centuries, 0, 0) - FULL_CIRCLE_MAS;
  // One millisecond of rotation is 15 milliarcseconds.
  const perMs = at(1) - at(0);
  const leftOver = insideTurn(at(86_164_098) - at(0)) - FULL_CIRCLE_MAS;
  expect(perMs).toBeCloseTo(15.04, 2);
  expect(-leftOver / perMs).toBeCloseTo(0.9, 1);
});

it("EPH-004 the ayanamsa has its defining value at its defining moment", () => {
  const moment = centuriesSinceJ2000((J2000_MS + (2_435_553.5 - 2_451_545) * 86_400_000) as TtMs);
  expect(meanAyanamsa(moment)).toBeCloseTo(23.245524743 * DEGREE_MAS, 4);
});

it("EPH-004 the ayanamsa grows by about 50.3 arcseconds a year", () => {
  const perYear = (meanAyanamsa(1 as Centuries) - meanAyanamsa(0 as Centuries)) / 100;
  expect(perYear / 1000).toBeCloseTo(50.3, 1);
});

it("EPH-007 the node goes once backwards round the sky in 18.6 years", () => {
  const perYear = (meanNode(0.01 as Centuries) - meanNode(0 as Centuries)) / FULL_CIRCLE_MAS;
  expect(-1 / perYear).toBeCloseTo(18.61, 2);
});
