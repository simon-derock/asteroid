import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { DEGREE_MAS, FULL_CIRCLE_MAS, type Mas, SIGN_MAS, signOf } from "../units/angle.ts";
import { firstInstant, type UtcMs, utcMs } from "../units/instant.ts";
import { BODIES, type Body, loadSky, type Sky } from "./index.ts";

const FOLDER = "data/ephemeris";
const DAY = 86_400_000;
const DATA_BUDGET_MAS = 100;

const sky = await committedSky();
const selfCheck: {
  longitudes: Record<Exclude<Body, "rahu" | "ketu">, [number, number][]>;
  orientation: Record<string, [number, number][]>;
} = JSON.parse(readFileSync(`${FOLDER}/self-check.json`, "utf8"));

async function committedSky(): Promise<Sky> {
  const manifest = JSON.parse(readFileSync(`${FOLDER}/manifest.json`, "utf8"));
  const bytes = new Uint8Array(readFileSync(`${FOLDER}/${manifest.file}`));
  const sha256 = async (data: Uint8Array) => createHash("sha256").update(data).digest("hex");
  const result = await loadSky(manifest, bytes, sha256);
  if (!result.ok) throw new Error(result.message);
  return result.sky;
}

/** The shorter way round from `b` to `a`, in milliarcseconds. */
function gap(a: number, b: number): number {
  const turn = (((a - b) % FULL_CIRCLE_MAS) + FULL_CIRCLE_MAS) % FULL_CIRCLE_MAS;
  return turn > FULL_CIRCLE_MAS / 2 ? turn - FULL_CIRCLE_MAS : turn;
}

/** Chennai clock time, which is UTC+05:30. */
function chennai(text: string): UtcMs {
  return utcMs(Date.parse(`${text}+05:30`));
}

const anyInstant = fc.integer({ min: sky.range.start, max: sky.range.end - 1 }).map(utcMs);
const anyBody = fc.constantFrom(...BODIES);

describe("range", () => {
  it.each(BODIES)("EPH-005 %s has a position at both ends of the range and none beyond", (body) => {
    const { start, end } = sky.range;
    for (const inside of [start, utcMs(start + 1), utcMs(end - 1)]) {
      expect(sky.siderealLongitude(body, inside)).toBeLessThan(FULL_CIRCLE_MAS);
    }
    for (const outside of [utcMs(start - 1), end, utcMs(end + 1)]) {
      expect(() => sky.siderealLongitude(body, outside)).toThrow(RangeError);
      expect(() => sky.exactSiderealLongitude(body, outside)).toThrow(RangeError);
    }
  });

  it("EPH-005 the Earth's orientation has the same limits", () => {
    const { start, end } = sky.range;
    expect(() => sky.orientation(start)).not.toThrow();
    expect(() => sky.orientation(utcMs(end - 1))).not.toThrow();
    expect(() => sky.orientation(utcMs(start - 1))).toThrow(RangeError);
    expect(() => sky.orientation(end)).toThrow(RangeError);
    expect(() => sky.orientation(Number.NaN as UtcMs)).toThrow(RangeError);
  });

  it("TIME-003 covers every local time from 1900 to 2099, and the Tamil month before it", () => {
    expect(sky.range.start).toBeLessThanOrEqual(Date.UTC(1900, 0, 1) - 35 * DAY);
    expect(sky.range.end).toBeGreaterThanOrEqual(Date.UTC(2100, 0, 1) + 3 * DAY);
  });
});

describe("angles", () => {
  it("NUM-001 the whole longitude is the exact one rounded down, inside one turn", () => {
    fc.assert(
      fc.property(anyBody, anyInstant, (body, at) => {
        const exact = sky.exactSiderealLongitude(body, at);
        expect(exact).toBeGreaterThanOrEqual(0);
        expect(exact).toBeLessThan(FULL_CIRCLE_MAS);
        expect(sky.siderealLongitude(body, at)).toBe(Math.floor(exact));
      }),
    );
  });

  it("NUM-002 the Moon passes 360° without leaving the circle", () => {
    // A month always contains one passage. Look at the milliseconds around it.
    const start = chennai("2026-12-01T00:00");
    const sinceStart = (at: UtcMs) => gap(sky.exactSiderealLongitude("moon", at), 0);
    let before = start;
    while (!(sinceStart(before) < 0 && sinceStart(utcMs(before + DAY)) >= 0)) {
      before = utcMs(before + DAY);
    }
    const passage = firstInstant((at) => sinceStart(at) >= 0, before, utcMs(before + DAY));
    expect(signOf(sky.siderealLongitude("moon", utcMs(passage - 1)))).toBe(12);
    expect(signOf(sky.siderealLongitude("moon", passage))).toBe(1);
  });

  it("EPH-007 Ketu is exactly opposite Rahu", () => {
    fc.assert(
      fc.property(anyInstant, (at) => {
        const rahu = sky.exactSiderealLongitude("rahu", at);
        const ketu = sky.exactSiderealLongitude("ketu", at);
        expect(Math.abs(rahu - ketu)).toBeCloseTo(FULL_CIRCLE_MAS / 2, 5);
      }),
    );
  });
});

describe("agreement with Skyfield, by the same stream (a self-check, not the final gate)", () => {
  const bodies = Object.entries(selfCheck.longitudes) as [Body, [number, number][]][];

  it.each(bodies)("EPH-002 EPH-003 BUD-001 %s is within 0.02 arcseconds", (body, rows) => {
    const errors = rows.map(([at, expected]) => {
      const { ayanamsa } = sky.orientation(utcMs(at));
      return Math.abs(gap(sky.exactSiderealLongitude(body, utcMs(at)) + ayanamsa, expected));
    });
    expect(rows.length).toBeGreaterThanOrEqual(60);
    expect(Math.max(...errors)).toBeLessThan(DATA_BUDGET_MAS / 5);
  });

  it.each([
    ["nutationInLongitude", 5],
    ["trueObliquity", 5],
    ["greenwichSiderealTime", 5],
  ] as const)("CHART-001 %s is within %d mas", (field, limit) => {
    const rows = selfCheck.orientation[field] ?? [];
    const errors = rows.map(([at, expected]) =>
      Math.abs(gap(sky.orientation(utcMs(at))[field], expected)),
    );
    expect(rows.length).toBeGreaterThanOrEqual(60);
    expect(Math.max(...errors)).toBeLessThan(limit);
  });
});

describe("SPEC.md section 20", () => {
  it("EPH-004 the mean Lahiri ayanamsa was 23.857056° on 2000-01-01 at 12:00 TT", () => {
    const at = utcMs(Date.UTC(2000, 0, 1, 12) - 63_830);
    const degrees = sky.orientation(at).ayanamsa / DEGREE_MAS;
    expect(Math.abs(degrees - 23.857056) * 3600).toBeLessThan(0.2);
  });

  it("EPH-002 Pournami ends in Chennai on 2026-12-24 at 06:58:14", () => {
    const isOver = (at: UtcMs) =>
      gap(sky.exactSiderealLongitude("moon", at), sky.exactSiderealLongitude("sun", at)) < 0;
    const expected = chennai("2026-12-24T06:58:14");
    const found = firstInstant(isOver, utcMs(expected - DAY / 2), utcMs(expected + DAY / 2));
    expect(Math.abs(found - expected)).toBeLessThanOrEqual(1000);
  });

  it("EPH-002 Thiruvathirai ends in Chennai on 2026-12-25 at 01:47:17", () => {
    const end = (6 * 48_000_000) as Mas;
    const expected = chennai("2026-12-25T01:47:17");
    const found = firstInstant(
      (at) => sky.siderealLongitude("moon", at) >= end,
      utcMs(expected - DAY / 2),
      utcMs(expected + DAY / 2),
    );
    expect(Math.abs(found - expected)).toBeLessThanOrEqual(1000);
  });

  it("EPH-002 the Sun enters Magaram in Chennai on 2026-01-14 at 15:07:17", () => {
    const expected = chennai("2026-01-14T15:07:17");
    const found = firstInstant(
      (at) => sky.siderealLongitude("sun", at) >= 9 * SIGN_MAS,
      utcMs(expected - DAY),
      utcMs(expected + DAY),
    );
    expect(Math.abs(found - expected)).toBeLessThanOrEqual(1000);
  });
});
