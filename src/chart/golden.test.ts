import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { syntheticSky } from "../../tests/support/synthetic-sky.ts";
import type { Body } from "../ephemeris/sky.ts";
import { type Mas, wrapMas } from "../units/angle.ts";
import { utcMs } from "../units/instant.ts";
import { currentPeriods, type DasaPeriod, dasas, subPeriods, vimshottari } from "./dasa.ts";
import { VARGAS, vargaSign } from "./varga.ts";

const sky = syntheticSky();

function golden<T>(name: string): T {
  return JSON.parse(readFileSync(`tests/golden/${name}.json`, "utf8")) as T;
}

describe("the golden values, which are calculated without this code", () => {
  it("VARGA-001 agrees on 300 longitudes and every border of all 16 charts", () => {
    const { columns, rows, parts } = golden<{
      columns: string[];
      rows: number[][];
      parts: Record<string, [start: number, sign: number][]>;
    }>("varga");
    expect(columns.slice(1).map((name) => name.toUpperCase())).toEqual([...VARGAS]);
    for (const [longitude, ...signs] of rows) {
      expect(VARGAS.map((varga) => vargaSign(varga, longitude as Mas))).toEqual(signs);
    }
    for (const varga of VARGAS) {
      const list = parts[varga.toLowerCase()] ?? [];
      expect(list.length).toBeGreaterThan(0);
      list.forEach(([start, sign], i) => {
        expect(vargaSign(varga, wrapMas(start - 1))).toBe(list.at(i - 1)?.[1]);
        expect(vargaSign(varga, wrapMas(start))).toBe(sign);
        expect(vargaSign(varga, wrapMas(start + 1))).toBe(sign);
      });
    }
  });

  it("CHART-005 agrees on the Vimshottari periods within 1 ms, at four levels", () => {
    type Row = [lord: Body, start: number, end: number];
    const { cases, fullDasa } = golden<{
      cases: {
        birth: number;
        moon: number;
        dasas: Row[];
        running: { at: number; levels: Row[] }[];
      }[];
      fullDasa: { case: number; rows: [Body, Body, Body, start: number][] };
    }>("vimshottari");
    const near = (found: number, expected: number) =>
      expect(Math.abs(found - expected)).toBeLessThanOrEqual(1);
    const same = (period: DasaPeriod | undefined, [lord, start, end]: Row) => {
      expect(period?.lords.at(-1)).toBe(lord);
      near(period?.span.start ?? Number.NaN, start);
      near(period?.span.end ?? Number.NaN, end);
    };
    const cycles = cases.map(({ birth, moon }) =>
      vimshottari({ ...sky, exactSiderealLongitude: () => moon }, utcMs(birth)),
    );
    cases.forEach((expected, i) => {
      const cycle = cycles[i];
      if (!cycle) throw new Error("every case has a cycle");
      expected.dasas.forEach((row, n) => {
        same(dasas(cycle)[n], row);
      });
      for (const { at, levels } of expected.running) {
        const current = currentPeriods(cycle, utcMs(at));
        if (current.kind !== "running") throw new Error("a period runs after birth");
        levels.forEach((row, level) => {
          same(current.periods[level], row);
        });
      }
    });

    const cycle = cycles[fullDasa.case];
    if (!cycle) throw new Error("the full dasa names a case");
    const parts = (period: DasaPeriod) => subPeriods(cycle, period);
    const sookshmams = dasas(cycle).slice(0, 1).flatMap(parts).flatMap(parts).flatMap(parts);
    expect(sookshmams).toHaveLength(fullDasa.rows.length);
    fullDasa.rows.forEach(([bukthi, antharam, sookshmam, start], i) => {
      expect(sookshmams[i]?.lords.slice(1)).toEqual([bukthi, antharam, sookshmam]);
      near(sookshmams[i]?.span.start ?? Number.NaN, start);
    });
  });
});
