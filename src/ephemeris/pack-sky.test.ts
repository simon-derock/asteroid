import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { DEGREE_MAS, FULL_CIRCLE_MAS, type Mas, SIGN_MAS, signOf } from "../units/angle.ts";
import { firstInstant, type UtcMs, utcMs } from "../units/instant.ts";
import { type Pack, readPack } from "./pack.ts";
import { loadSky, skyFromPack } from "./pack-sky.ts";
import { valueAt } from "./series.ts";
import { BODIES, type Body } from "./sky.ts";

const FOLDER = "data/ephemeris";
const DAY = 86_400_000;

const manifest = JSON.parse(readFileSync(`${FOLDER}/manifest.json`, "utf8"));
const bytes = new Uint8Array(readFileSync(`${FOLDER}/${manifest.file}`));
const sha256 = async (data: Uint8Array) => createHash("sha256").update(data).digest("hex");
const pack = await committedPack();
const sky = skyFromPack(pack);

async function committedPack(): Promise<Pack> {
  const result = await readPack(manifest, bytes, sha256);
  if (!result.ok) throw new Error(result.message);
  return result.pack;
}

type Row = readonly (number | string | boolean)[];

/** One file of tests/golden. Its README explains the columns and the tolerances. */
function golden(name: string) {
  const file: {
    columns: string[];
    rows: Row[];
    tolerance: Record<string, number>;
  } = JSON.parse(readFileSync(`tests/golden/${name}.json`, "utf8"));
  const column = (title: string): number => {
    const index = file.columns.indexOf(title);
    if (index < 0) throw new Error(`${name} has no column ${title}`);
    return index;
  };
  return { rows: file.rows, tolerance: file.tolerance, column };
}

function largest(errors: number[]): number {
  return Math.max(...errors.map(Math.abs));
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

it("EPH-006 gives a sky with the version of its data, or the reason why not", async () => {
  const loaded = await loadSky(manifest, bytes, sha256);
  expect(loaded.ok && loaded.packVersion).toBe(manifest.version);
  expect(loaded.ok && loaded.sky.range).toEqual(pack.range);
  const refused = await loadSky(manifest, bytes.slice(1), sha256);
  expect(refused.ok ? "loaded" : refused.reason).toBe("hash");
});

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
  it("NUM-001 the whole longitude is the exact one rounded down, inside one turn", async () => {
    await fc.assert(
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

  it("EPH-007 Ketu is exactly opposite Rahu", async () => {
    await fc.assert(
      fc.property(anyInstant, (at) => {
        const rahu = sky.exactSiderealLongitude("rahu", at);
        const ketu = sky.exactSiderealLongitude("ketu", at);
        expect(Math.abs(rahu - ketu)).toBeCloseTo(FULL_CIRCLE_MAS / 2, 5);
      }),
    );
  });
});

describe("golden values from the independent calculation in tools/reference", () => {
  it("TIME-004 Delta T is within 5 ms", async () => {
    const { rows, column } = golden("positions");
    const { deltaT } = pack.series;
    const errors = rows.map(
      (row) =>
        valueAt(deltaT, (row[column("at")] as number) - pack.epochMs) -
        (row[column("deltaT")] as number),
    );
    expect(largest(errors)).toBeLessThanOrEqual(5);
  });

  it.each(BODIES)("EPH-002 EPH-004 EPH-007 BUD-001 %s agrees at 500 moments", (body) => {
    const { rows, column, tolerance } = golden("positions");
    // Ketu is not in the file, because it is opposite Rahu by definition.
    const [source, offset] =
      body === "ketu" ? (["rahu", FULL_CIRCLE_MAS / 2] as const) : ([body, 0] as const);
    const errors = rows.map((row) =>
      gap(
        sky.exactSiderealLongitude(body, row[column("at")] as UtcMs),
        (row[column(source)] as number) + offset,
      ),
    );
    expect(errors).toHaveLength(500);
    expect(largest(errors)).toBeLessThanOrEqual(tolerance[source] as number);
  });

  it("EPH-002 planets agree while they stand still before turning", () => {
    const { rows, column, tolerance } = golden("positions-stations");
    const errors = rows.map((row) =>
      gap(
        sky.exactSiderealLongitude(row[column("body")] as Body, row[column("at")] as UtcMs),
        row[column("longitude")] as number,
      ),
    );
    expect(largest(errors)).toBeLessThanOrEqual(tolerance.longitude as number);
  });

  it("EPH-003 planets agree close to the Sun, and stay near their true place behind it", () => {
    const { rows, column, tolerance } = golden("positions-near-sun");
    const errorsFrom = (name: string, behindSun: boolean) =>
      rows
        .filter((row) => row[column("behindSun")] === behindSun)
        .map((row) =>
          gap(
            sky.exactSiderealLongitude(row[column("body")] as Body, row[column("at")] as UtcMs),
            row[column(name)] as number,
          ),
        );
    expect(largest(errorsFrom("longitude", false))).toBeLessThanOrEqual(
      tolerance.longitude as number,
    );
    expect(largest(errorsFrom("withoutSunDeflection", true))).toBeLessThanOrEqual(1800);
  });

  it.each(["ayanamsa", "trueObliquity", "nutationInLongitude", "greenwichSiderealTime"] as const)(
    "CHART-001 EPH-004 %s agrees at 100 moments",
    (field) => {
      const { rows, column, tolerance } = golden("orientation");
      const errors = rows.map((row) =>
        gap(sky.orientation(row[column("at")] as UtcMs)[field], row[column(field)] as number),
      );
      expect(errors).toHaveLength(100);
      expect(largest(errors)).toBeLessThanOrEqual(tolerance[field] as number);
    },
  );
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
