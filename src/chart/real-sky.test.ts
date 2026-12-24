import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { BODIES, loadSky, type Sky } from "../ephemeris/index.ts";
import { FULL_CIRCLE_MAS } from "../units/angle.ts";
import { type UtcMs, utcMs } from "../units/instant.ts";
import { place } from "../units/place.ts";
import { chartAt } from "./chart.ts";
import { lagnamAt } from "./lagnam.ts";
import { bodyStay, largestStray } from "./stay.ts";
import { VARGAS, vargaSign } from "./varga.ts";

const sky = await realSky();

async function realSky(): Promise<Sky> {
  const folder = "data/ephemeris";
  const manifest = JSON.parse(readFileSync(`${folder}/manifest.json`, "utf8"));
  const bytes = new Uint8Array(readFileSync(`${folder}/${manifest.file}`));
  const result = await loadSky(manifest, bytes, async (data) =>
    createHash("sha256").update(data).digest("hex"),
  );
  if (!result.ok) throw new Error(result.message);
  return result.sky;
}

function golden<T>(name: string): T {
  return JSON.parse(readFileSync(`tests/golden/${name}.json`, "utf8")) as T;
}

/** The shorter way round between two longitudes, positive when `to` is ahead. */
function turnFrom(from: number, to: number): number {
  const half = FULL_CIRCLE_MAS / 2;
  return ((((to - from + half) % FULL_CIRCLE_MAS) + FULL_CIRCLE_MAS) % FULL_CIRCLE_MAS) - half;
}

describe("the golden values, with the planets of the data pack", () => {
  it("CHART-001 agrees on the Lagnam within 1 arcsecond, 60°S to 60°N", () => {
    const { rows, tolerance } = golden<{
      rows: [at: number, deltaT: number, latitude: number, longitude: number, lagnam: number][];
      tolerance: { lagnam: number };
    }>("lagnam");
    expect(rows).toHaveLength(500);
    for (const [at, , latitude, longitude, expected] of rows) {
      const lagnam = lagnamAt(sky, place(latitude, longitude), utcMs(at));
      const found = lagnam.kind === "rising" ? lagnam.longitude : Number.NaN;
      expect(Math.abs(turnFrom(expected, found))).toBeLessThanOrEqual(tolerance.lagnam);
    }
  });

  it("CHART-003 agrees on the house of every body", () => {
    const { rows } = golden<{ columns: string[]; rows: number[][] }>("houses");
    for (const [at = 0, , latitude = 0, longitude = 0, lagnamSign, ...houses] of rows) {
      const chart = chartAt(sky, place(latitude, longitude), utcMs(at));
      if (chart.kind === "polar") throw new Error("expected a Lagnam");
      expect(chart.lagnam.sign).toBe(lagnamSign);
      expect(BODIES.map((body) => chart.bodies[body].house)).toEqual(houses);
    }
  });
});

describe("CHART-004 on the real planets", () => {
  const anyInstant = fc
    .integer({ min: Date.UTC(1900, 0, 1), max: Date.UTC(2099, 0, 1) })
    .map((ms) => utcMs(ms));
  const anyBody = fc.constantFrom(...BODIES);

  it("no body ever strays further from a straight line than a step allows", async () => {
    await fc.assert(
      fc.property(
        anyInstant,
        anyBody,
        fc.double({ min: 0, max: 1, noNaN: true }),
        (at, body, size) => {
          // From 2 minutes to 10 days, with as many short steps as long ones.
          const half = Math.round(60_000 * (5 * 24 * 60) ** size);
          const from = sky.exactSiderealLongitude(body, at);
          const along = (ms: number) =>
            turnFrom(from, sky.exactSiderealLongitude(body, utcMs(at + ms)));
          const stray = Math.abs(along(half) - along(2 * half) / 2);
          expect(stray).toBeLessThan(largestStray(2 * half));
        },
      ),
      { numRuns: 20_000 },
    );
  });

  it("finds stays that are right at both edges and unbroken in between", async () => {
    await fc.assert(
      fc.property(anyInstant, anyBody, fc.constantFrom(...VARGAS), (at, body, varga) => {
        const { sign, from, until } = bodyStay(sky, body, varga, at);
        fc.pre(from.kind === "changes" && until.kind === "changes");
        const signAt = (t: number) =>
          vargaSign(varga, sky.siderealLongitude(body, Math.floor(t) as UtcMs));
        expect(signAt(from.at - 1)).not.toBe(sign);
        expect(signAt(until.at)).not.toBe(sign);
        for (let part = 0; part <= 500; part++) {
          expect(signAt(from.at + ((until.at - 1 - from.at) * part) / 500)).toBe(sign);
        }
      }),
      { numRuns: 200 },
    );
  });
});
