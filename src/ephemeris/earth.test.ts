import { expect, it } from "vitest";
import { DEGREE_MAS, FULL_CIRCLE_MAS } from "../units/angle.ts";
import { utcMs } from "../units/instant.ts";
import { MAS_PER_RADIAN } from "./angles.ts";
import { meanNode } from "./mean-node.ts";
import { readNutation } from "./nutation.ts";
import { meanAyanamsa, meanObliquity } from "./precession.ts";
import { greenwichSiderealTime } from "./sidereal-time.ts";
import { type Centuries, centuriesSinceJ2000, DAY_MS, J2000_MS, type TtMs } from "./time-scale.ts";

// Expected values in radians from the test suite of ERFA (BSD 3-Clause), the library behind
// Astropy: github.com/liberfa/erfa, src/t_erfa_c.c. It uses Modified Julian Dates.
const atMjd = (mjd: number): number => (mjd - 40_587) * DAY_MS;
const ERFA_DAY = 53_736;
const day = centuriesSinceJ2000(atMjd(ERFA_DAY) as TtMs);

function nutationAt(t: Centuries): { longitude: number; obliquity: number } {
  const nutation = { longitude: 0, obliquity: 0 };
  readNutation(t, nutation);
  return nutation;
}

/** Radians of sidereal time in the first turn, with the same date used as UT1 and as TT. */
function siderealTime(nutationInLongitude: number, trueObliquity: number): number {
  const angle = greenwichSiderealTime(
    utcMs(atMjd(ERFA_DAY)),
    day,
    nutationInLongitude,
    trueObliquity,
  );
  return (angle % FULL_CIRCLE_MAS) / MAS_PER_RADIAN;
}

/** One milliarcsecond in radians. */
const MAS = 1 / MAS_PER_RADIAN;

it("CHART-001 nutation agrees with eraNut00b to 0.01 mas", () => {
  const { longitude, obliquity } = nutationAt(day);
  expect(Math.abs(longitude * MAS - -0.9632552291148363e-5)).toBeLessThan(0.01 * MAS);
  expect(Math.abs(obliquity * MAS - 0.4063197106621159e-4)).toBeLessThan(0.01 * MAS);
});

it("CHART-001 mean obliquity agrees with eraObl06", () => {
  const t = centuriesSinceJ2000(atMjd(54_388) as TtMs);
  expect(meanObliquity(t) * MAS).toBeCloseTo(0.4090749229387258, 12);
});

it("CHART-001 mean sidereal time agrees with eraGmst06 and eraEect00 to 0.1 mas", () => {
  const expected = 1.7541749718700912 + 0.20460850048851252e-8;
  expect(Math.abs(siderealTime(0, 0) - expected)).toBeLessThan(0.1 * MAS);
});

it("CHART-001 apparent sidereal time agrees with eraGst06a to 1 mas", () => {
  const { longitude, obliquity } = nutationAt(day);
  const found = siderealTime(longitude, meanObliquity(day) + obliquity);
  expect(Math.abs(found - 1.754166137675019)).toBeLessThan(MAS);
});

it("CHART-001 sidereal time swings by 2.64 mas with the Moon's node", () => {
  // The node is at 90° and then at 270°, 9.3 years apart. Everything else is taken away.
  const swing = [0.01812, 0.11119].map((year) => {
    const t = year as Centuries;
    const precession = 14.506 + 4_612_156.534 * t + 1391.5817 * t ** 2 - 0.00044 * t ** 3;
    const rotation = greenwichSiderealTime(utcMs(J2000_MS), t, 0, 0) - precession;
    return rotation - 0.779057273264 * FULL_CIRCLE_MAS;
  });
  expect(swing[0]).toBeCloseTo(2.64, 2);
  expect(swing[1]).toBeCloseTo(-2.64, 2);
});

it("EPH-004 the ayanamsa has its defining value at its defining moment", () => {
  const moment = centuriesSinceJ2000((J2000_MS + (2_435_553.5 - 2_451_545) * DAY_MS) as TtMs);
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
