import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { EarthOrientation, Sky } from "../ephemeris/sky.ts";
import { DEGREE_MAS, FULL_CIRCLE_MAS, wrapMas } from "../units/angle.ts";
import { interval, utcMs } from "../units/instant.ts";
import { type Place, place } from "../units/place.ts";
import { type Lagnam, lagnamAt } from "./lagnam.ts";

const RADIANS_PER_MAS = Math.PI / 648_000_000;

function orientation(degrees: {
  siderealTime: number;
  obliquity?: number;
  ayanamsa?: number;
  nutation?: number;
}): EarthOrientation {
  return {
    greenwichSiderealTime: wrapMas(degrees.siderealTime * DEGREE_MAS),
    trueObliquity: wrapMas((degrees.obliquity ?? 23.44) * DEGREE_MAS),
    ayanamsa: wrapMas((degrees.ayanamsa ?? 0) * DEGREE_MAS),
    nutationInLongitude: (degrees.nutation ?? 0) * DEGREE_MAS,
  };
}

function lagnam(earth: EarthOrientation, where: Place): Lagnam {
  const sky: Sky = {
    range: interval(utcMs(0), utcMs(1)),
    siderealLongitude: () => wrapMas(0),
    exactSiderealLongitude: () => 0,
    orientation: () => earth,
  };
  return lagnamAt(sky, where, utcMs(0));
}

/**
 * Where a point of the ecliptic stands in the sky, by turning it step by step: ecliptic to equator,
 * then hour angle, then height. It shares no formula with lagnam.ts.
 */
function inTheSky(tropicalMas: number, earth: EarthOrientation, where: Place) {
  const longitude = tropicalMas * RADIANS_PER_MAS;
  const tilt = earth.trueObliquity * RADIANS_PER_MAS;
  const latitude = (where.latitude * Math.PI) / 180;
  const declination = Math.asin(Math.sin(tilt) * Math.sin(longitude));
  const rightAscension = Math.atan2(Math.cos(tilt) * Math.sin(longitude), Math.cos(longitude));
  const localTime =
    earth.greenwichSiderealTime * RADIANS_PER_MAS + (where.longitude * Math.PI) / 180;
  const hourAngle = localTime - rightAscension;
  return {
    height:
      Math.sin(latitude) * Math.sin(declination) +
      Math.cos(latitude) * Math.cos(declination) * Math.cos(hourAngle),
    isEast: Math.sin(hourAngle) < 0,
  };
}

const degreesOf = (result: Lagnam): number =>
  result.kind === "rising" ? result.longitude / DEGREE_MAS : Number.NaN;

describe("CHART-001 the Lagnam", () => {
  it("is the point of the ecliptic on the eastern horizon, to 1 mas, up to 66 degrees north and south", async () => {
    await fc.assert(
      fc.property(
        fc.record({
          siderealTime: fc.double({ min: 0, max: 359.999999, noNaN: true }),
          obliquity: fc.double({ min: 23.41, max: 23.46, noNaN: true }),
          ayanamsa: fc.double({ min: 22, max: 26, noNaN: true }),
          nutation: fc.double({ min: -0.005, max: 0.005, noNaN: true }),
        }),
        fc.double({ min: -66, max: 66, noNaN: true }),
        fc.double({ min: -180, max: 180, noNaN: true }),
        (degrees, latitude, longitude) => {
          const earth = orientation(degrees);
          const where = place(latitude, longitude);
          const result = lagnam(earth, where);
          if (result.kind !== "rising") throw new Error("expected a Lagnam below the polar circle");
          const tropical = result.longitude + earth.ayanamsa + earth.nutationInLongitude;
          // Smaller longitudes rise first, so the rounded-down point is up and the next is not.
          expect(inTheSky(tropical, earth, where).height).toBeGreaterThan(-1e-14);
          expect(inTheSky(tropical + 1, earth, where).height).toBeLessThan(1e-14);
          expect(inTheSky(tropical, earth, where).isEast).toBe(true);
        },
      ),
      { numRuns: 2000 },
    );
  });

  it.each([-66, -45, -13, 0, 13.0827, 45, 66])(
    "at latitude %s has 0° Aries rising at 18 h and 0° Libra at 6 h of sidereal time",
    (latitude) => {
      const at = (siderealTime: number): number =>
        degreesOf(lagnam(orientation({ siderealTime }), place(latitude, 0)));
      expect(Math.min(at(270), 360 - at(270))).toBeLessThan(1e-6);
      expect(at(90)).toBeCloseTo(180, 6);
    },
  );

  it("counts the place's longitude eastward and wraps it", () => {
    const direct = lagnam(orientation({ siderealTime: 20 }), place(13, 0));
    expect(lagnam(orientation({ siderealTime: 300 }), place(13, 80))).toEqual(direct);
    expect(lagnam(orientation({ siderealTime: 120 }), place(13, -100))).toEqual(direct);
  });

  it("EPH-004 takes off the ayanamsa and the nutation, so that nutation counts once", () => {
    const tropical = degreesOf(lagnam(orientation({ siderealTime: 100 }), place(13, 80)));
    const sidereal = degreesOf(
      lagnam(orientation({ siderealTime: 100, ayanamsa: 24, nutation: -0.004 }), place(13, 80)),
    );
    expect(tropical - sidereal).toBeCloseTo(23.996, 6);
  });

  it("moves forward all the time and goes round once in a turn of the Earth", () => {
    for (const latitude of [-66.5, -30, 0, 13, 66.5]) {
      let total = 0;
      let last = 0;
      for (let step = 0; step <= 3600; step++) {
        const siderealTime = (step / 10) % 360;
        const now = degreesOf(lagnam(orientation({ siderealTime }), place(latitude, 0)));
        const forward = (now - last + 360) % 360;
        if (step > 0) {
          expect(forward).toBeGreaterThan(0);
          total += forward;
        }
        last = now;
      }
      expect(total).toBeCloseTo(360, 5);
    }
  });

  it.each([66.57, 78, 90, -66.57, -90])(
    "says so instead of giving a number inside the polar circle, at %s",
    (latitude) => {
      for (let siderealTime = 0; siderealTime < 360; siderealTime += 15) {
        expect(lagnam(orientation({ siderealTime }), place(latitude, 25))).toEqual({
          kind: "polar",
        });
      }
    },
  );

  it("draws the polar line from the obliquity of the moment", () => {
    const at = (obliquity: number, latitude: number): string =>
      lagnam(orientation({ siderealTime: 0, obliquity }), place(latitude, 0)).kind;
    // Up to 0.001° below the circle counts as inside it.
    expect(at(23.44, 66.5589)).toBe("rising");
    expect(at(23.44, 66.5591)).toBe("polar");
    expect(at(23.45, 66.5489)).toBe("rising");
    expect(at(23.45, 66.5491)).toBe("polar");
  });

  it("stays inside one turn", () => {
    const result = lagnam(orientation({ siderealTime: 270, ayanamsa: 24 }), place(0, 0));
    expect(degreesOf(result)).toBeCloseTo(336, 5);
    expect(result.kind === "rising" && result.longitude < FULL_CIRCLE_MAS).toBe(true);
  });
});
