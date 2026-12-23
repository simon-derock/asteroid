import { expect, it } from "vitest";
import { BODIES } from "../../src/ephemeris/sky.ts";
import { arcFrom, SIGN_MAS } from "../../src/units/angle.ts";
import { utcMs } from "../../src/units/instant.ts";
import { syntheticSky } from "./synthetic-sky.ts";

const sky = syntheticSky();

it("EPH-005 refuses dates outside its range", () => {
  expect(() => sky.siderealLongitude("sun", utcMs(Date.UTC(2100, 0, 1)))).toThrow(RangeError);
});

it("BOARD-004 keeps Ketu opposite Rahu", () => {
  const at = utcMs(Date.UTC(2026, 5, 1));
  const gap = arcFrom(sky.siderealLongitude("rahu", at), sky.siderealLongitude("ketu", at));
  expect(Math.abs(gap - 6 * SIGN_MAS)).toBeLessThanOrEqual(1);
});

it("gives every body a position", () => {
  for (const body of BODIES) {
    expect(sky.siderealLongitude(body, utcMs(0))).toBeGreaterThanOrEqual(0);
  }
});
