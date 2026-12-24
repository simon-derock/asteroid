import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { syntheticSky } from "../../tests/support/synthetic-sky.ts";
import { BODIES, type Body, type Sky } from "../ephemeris/sky.ts";
import { DEGREE_MAS, PADA_MAS, SIGN_MAS, wrapMas } from "../units/angle.ts";
import { utcMs } from "../units/instant.ts";
import { place } from "../units/place.ts";
import { chartAt, divisionalChartAt } from "./chart.ts";
import { lagnamAt } from "./lagnam.ts";
import { lagnamStay } from "./stay.ts";
import { VARGAS, vargaSign } from "./varga.ts";

const sky = syntheticSky();
const CHENNAI = place(13.0827, 80.2707);
const POLAR = place(70, 25);
const DAY = 86_400_000;
const NOW = utcMs(Date.UTC(2026, 11, 24, 6));

/** The synthetic sky with the Moon held at one longitude. */
function moonAt(mas: number): Sky {
  const at = wrapMas(mas);
  return {
    ...sky,
    siderealLongitude: (body, t) => (body === "moon" ? at : sky.siderealLongitude(body, t)),
  };
}

const anyInstant = fc
  .integer({ min: Date.UTC(1905, 0, 1), max: Date.UTC(2095, 0, 1) })
  .map((ms) => utcMs(ms));

describe("CHART-003 what a chart says about each planet", () => {
  // Border, then sign, position in the sign, nakshatra and pada at the border itself.
  it.each([
    ["Rishabam begins", SIGN_MAS, 2, 0, 3, 2],
    ["Bharani begins", 48_000_000, 1, 48_000_000, 2, 1],
    ["the second pada of Ashwini begins", PADA_MAS, 1, PADA_MAS, 1, 2],
    ["Mesham begins", 0, 1, 0, 1, 1],
  ])("is right at the border where %s", (_, border, sign, intoSign, nakshatra, pada) => {
    const moon = chartAt(moonAt(border), CHENNAI, NOW).bodies.moon;
    expect(moon).toMatchObject({ longitude: border, sign, intoSign, nakshatra, pada });
    const justAfter = chartAt(moonAt(border + 1), CHENNAI, NOW).bodies.moon;
    expect(justAfter).toMatchObject({ sign, intoSign: intoSign + 1, nakshatra, pada });
    const justBefore = chartAt(moonAt(border - 1), CHENNAI, NOW).bodies.moon;
    expect(justBefore.intoSign).toBe((intoSign === 0 ? SIGN_MAS : intoSign) - 1);
    expect([justBefore.nakshatra, justBefore.pada]).not.toEqual([nakshatra, pada]);
  });

  it("reads 13°20′ of Simmam as the start of Pooram, pada 1", () => {
    const moon = chartAt(moonAt((120 + 13) * DEGREE_MAS + 20 * 60_000), CHENNAI, NOW).bodies.moon;
    expect(moon).toMatchObject({ sign: 5, intoSign: 48_000_000, nakshatra: 11, pada: 1 });
  });

  it("counts whole-sign houses from the Lagnam for every body", async () => {
    await fc.assert(
      fc.property(anyInstant, (at) => {
        const chart = chartAt(sky, CHENNAI, at);
        if (chart.kind === "polar") throw new Error("expected a Lagnam");
        expect(chart.lagnam.house).toBe(1);
        const lagnam = lagnamAt(sky, CHENNAI, at);
        expect(lagnam).toEqual({ kind: "rising", longitude: chart.lagnam.longitude });
        for (const body of BODIES) {
          const { sign, house, longitude } = chart.bodies[body];
          expect(longitude).toBe(sky.siderealLongitude(body, at));
          // Walking house − 1 signs on from the Lagnam arrives at the body.
          expect(((chart.lagnam.sign - 1 + house - 1) % 12) + 1).toBe(sign);
        }
      }),
    );
  });

  it("still places every planet inside the polar circle, without houses", () => {
    const chart = chartAt(sky, POLAR, NOW);
    expect(chart.kind).toBe("polar");
    expect(Object.keys(chart.bodies)).toEqual([...BODIES]);
    expect(chart.bodies.sun).not.toHaveProperty("house");
    expect(chart).not.toHaveProperty("lagnam");
  });
});

describe("VARGA-001 viewing a divisional chart", () => {
  it.each(VARGAS)("puts every body in its %s sign and house", (varga) => {
    const chart = divisionalChartAt(sky, CHENNAI, varga, NOW);
    if (chart.kind === "polar") throw new Error("expected a Lagnam");
    expect(chart.varga).toBe(varga);
    for (const body of BODIES) {
      const { sign, house } = chart.bodies[body];
      expect(sign).toBe(vargaSign(varga, sky.siderealLongitude(body, NOW)));
      expect(((chart.lagnam.sign - 1 + house - 1) % 12) + 1).toBe(sign);
    }
  });

  it("agrees with the birth chart in D1", async () => {
    await fc.assert(
      fc.property(anyInstant, (at) => {
        const birth = chartAt(sky, CHENNAI, at);
        const divided = divisionalChartAt(sky, CHENNAI, "D1", at);
        if (birth.kind === "polar" || divided.kind === "polar") throw new Error("not polar");
        expect(divided.lagnam.sign).toBe(birth.lagnam.sign);
        const houses = (chart: typeof birth | typeof divided) =>
          BODIES.map((body: Body) => chart.bodies[body].house);
        expect(houses(divided)).toEqual(houses(birth));
      }),
    );
  });

  it("gives signs without houses inside the polar circle", () => {
    const chart = divisionalChartAt(sky, POLAR, "D9", NOW);
    expect(chart.kind).toBe("polar");
    expect(chart.bodies.moon).toEqual({
      sign: vargaSign("D9", sky.siderealLongitude("moon", NOW)),
    });
  });
});

describe("VARGA-003 the short life of a D60 Lagnam", () => {
  it("comes with every D60 chart, and is about 2 minutes", () => {
    let at = NOW;
    let changes = 0;
    while (at < NOW + DAY) {
      const chart = divisionalChartAt(sky, CHENNAI, "D60", at);
      if (chart.kind === "polar") throw new Error("expected a Lagnam");
      expect({ kind: "rising", stay: chart.lagnam }).toEqual(lagnamStay(sky, CHENNAI, "D60", at));
      const minutes = (chart.lagnam.until.at - chart.lagnam.from.at) / 60_000;
      expect(minutes).toBeGreaterThan(1.5);
      expect(minutes).toBeLessThan(2.5);
      at = chart.lagnam.until.at;
      changes++;
    }
    expect((at - NOW) / changes / 60_000).toBeCloseTo(2, 1);
  });
});
