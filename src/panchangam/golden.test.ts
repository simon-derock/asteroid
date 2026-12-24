import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { loadSky, type Sky } from "../ephemeris/index.ts";
import { type UtcMs, utcMs } from "../units/instant.ts";
import { type Place, place } from "../units/place.ts";
import {
  type DatedTamilDay,
  datedTamilDayAt,
  LIMB_KINDS,
  type LimbKind,
  limbAt,
  limbsDuring,
  type SolarDay,
  solarDayAt,
} from "./index.ts";

// Compares the panchangam with values from the independent calculation in tools/reference.
// tests/golden/README.md explains the files. Never change a value there to make this pass.

const HOUR = 3_600_000;
const DAY = 86_400_000;
const inIndia = () => 5.5 * HOUR;
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const sky = await realSky();

async function realSky(): Promise<Sky> {
  const manifest = JSON.parse(readFileSync("data/ephemeris/manifest.json", "utf8"));
  const bytes = new Uint8Array(readFileSync(`data/ephemeris/${manifest.file}`));
  const sha256 = async (data: Uint8Array) => createHash("sha256").update(data).digest("hex");
  const loaded = await loadSky(manifest, bytes, sha256);
  if (!loaded.ok) throw new Error(loaded.message);
  return loaded.sky;
}

const golden = (name: string) => JSON.parse(readFileSync(`tests/golden/${name}.json`, "utf8"));
const at = (ms: number): UtcMs => utcMs(ms);

function dayAt(where: Place, instant: number): SolarDay {
  const found = solarDayAt(sky, where, at(instant));
  if (found.kind === "noSunrise") throw new Error(`the Sun ${found.sun}`);
  return found;
}

/** The largest difference, so that a failure says how far off the worst case is. */
class Worst {
  ms = 0;
  add(found: number, expected: number): void {
    this.ms = Math.max(this.ms, Math.abs(found - expected));
  }
}

describe("PAN-001 sunrise and sunset against the reference", () => {
  it("agree on every day of 2026 in Chennai", () => {
    const file = golden("sunrise-chennai-2026");
    const where = place(file.place.latitude, file.place.longitude);
    const [rise, set] = [new Worst(), new Worst()];
    expect(file.rows).toHaveLength(365);
    for (const [, sunrise, sunset] of file.rows) {
      const found = dayAt(where, sunrise + HOUR);
      rise.add(found.sunrise, sunrise);
      set.add(found.sunset, sunset);
    }
    expect(rise.ms).toBeLessThanOrEqual(file.tolerance.sunrise);
    expect(set.ms).toBeLessThanOrEqual(file.tolerance.sunset);
  });

  it("agree at 200 places between 60° south and 60° north, from 1900 to 2099", () => {
    const file = golden("sunrise-places");
    const [rise, set] = [new Worst(), new Worst()];
    expect(file.rows).toHaveLength(200);
    for (const [, latitude, longitude, sunrise, sunset] of file.rows) {
      const found = dayAt(place(latitude, longitude), sunrise + HOUR);
      rise.add(found.sunrise, sunrise);
      set.add(found.sunset, sunset);
    }
    expect(rise.ms).toBeLessThanOrEqual(file.tolerance.sunrise);
    expect(set.ms).toBeLessThanOrEqual(file.tolerance.sunset);
  });

  it("agree on which polar days have no sunrise", () => {
    const { polarRows } = golden("sunrise-places");
    expect(polarRows).toHaveLength(8);
    for (const [midnight, latitude, longitude, sun] of polarRows) {
      const found = solarDayAt(sky, place(latitude, longitude), at(midnight + DAY));
      const expected = sun === "alwaysUp" ? "staysUp" : "staysDown";
      expect(found).toEqual({ kind: "noSunrise", sun: expected });
    }
  });
});

describe("PAN-006 the limbs of 2026 against the reference", () => {
  const file = golden("limbs-2026");

  it.each(LIMB_KINDS)("finds every change of %s, and no other", (limb: LimbKind) => {
    const rows: [number, number][] = file[limb].map(([ms, part]: number[]) => [ms, part]);
    const { start, end } = file.range;
    const found = limbsDuring(sky, limb, { start: at(start), end: at(end) }).slice(1);
    expect(found.map((one) => one.number)).toEqual(rows.map(([, part]) => part));

    const worst = new Worst();
    found.forEach((one, i) => {
      worst.add(one.start, rows[i]?.[0] ?? Number.NaN);
    });
    expect(worst.ms).toBeLessThanOrEqual(file.tolerance.at);
  });

  it("PAN-002 PAN-003 PAN-004 PAN-005 finds the same limb from its middle", () => {
    for (const limb of LIMB_KINDS) {
      const rows: number[][] = file[limb];
      for (let i = 0; i + 1 < rows.length; i += 7) {
        const [start = 0, part] = rows[i] ?? [];
        const [end = 0] = rows[i + 1] ?? [];
        const found = limbAt(sky, limb, at(Math.floor((start + end) / 2)));
        expect(found.number).toBe(part);
        expect(Math.abs(found.start - start)).toBeLessThanOrEqual(file.tolerance.at);
        expect(Math.abs(found.end - end)).toBeLessThanOrEqual(file.tolerance.at);
      }
    }
  });
});

describe("PAN-008 Tamil dates in Chennai against the reference", () => {
  const file = golden("tamil-dates-2026-2027");
  const chennai = place(file.place.latitude, file.place.longitude);

  function tamilDayAt(instant: number): DatedTamilDay {
    const found = datedTamilDayAt(sky, chennai, inIndia, at(instant));
    if (found.kind === "noSunrise") throw new Error(`the Sun ${found.sun}`);
    return found;
  }

  it("PAN-001 agree in month, date and weekday on all 730 days", () => {
    expect(file.rows).toHaveLength(730);
    for (const [, weekday, month, day, sunrise] of file.rows) {
      const found = tamilDayAt(sunrise + HOUR);
      expect(found.date).toMatchObject({ kind: "tamilDate", month, day });
      expect(WEEKDAYS[found.vaaram - 1]).toBe(weekday);
    }
  });

  it("PAN-001 keep the date and weekday of the day before until 1 s before sunrise", () => {
    let before: { month: number; day: number; weekday: string } | null = null;
    for (const [, weekday, month, day, sunrise] of file.rows) {
      if (before) {
        const found = tamilDayAt(sunrise - 1000);
        expect(found.date).toMatchObject({ month: before.month, day: before.day });
        expect(WEEKDAYS[found.vaaram - 1]).toBe(before.weekday);
      }
      before = { month, day, weekday };
    }
  });
});
