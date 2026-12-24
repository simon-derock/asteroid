import * as fc from "fast-check";
import { expect, it } from "vitest";
import { interval, utcMs } from "../units/instant.ts";
import { dailyNutation } from "./daily-nutation.ts";
import { type Nutation, readNutation } from "./nutation.ts";
import { centuriesSinceJ2000, DAY_MS, type TtMs } from "./time-scale.ts";

const range = interval(utcMs(Date.UTC(1899, 10, 11)), utcMs(Date.UTC(2100, 1, 20)));

function fromSeries(at: number): Nutation {
  const nutation = { longitude: 0, obliquity: 0 };
  readNutation(centuriesSinceJ2000(at as TtMs), nutation);
  return nutation;
}

function fromDays(read: ReturnType<typeof dailyNutation>, at: number): Nutation {
  const nutation = { longitude: 0, obliquity: 0 };
  read(at as TtMs, nutation);
  return nutation;
}

it("CHART-001 daily values give the full series within 0.1 mas from 1899 to 2100", () => {
  const read = dailyNutation(range);
  // Not a whole number of hours, so that every part of a day is reached.
  const step = 3.37 * DAY_MS + 12_345;
  let worst = 0;
  for (let at = range.start - 120_000; at < range.end + 120_000; at += step) {
    const found = fromDays(read, at);
    const expected = fromSeries(at);
    worst = Math.max(
      worst,
      Math.abs(found.longitude - expected.longitude),
      Math.abs(found.obliquity - expected.obliquity),
    );
  }
  expect(worst).toBeLessThan(0.1);
});

it("CHART-001 a whole day has the value of the series, and there is no step beside it", () => {
  const read = dailyNutation(range);
  const day = Date.UTC(2026, 11, 24);
  expect(fromDays(read, day)).toEqual(fromSeries(day));
  for (const beside of [day - 1, day + 1]) {
    expect(fromDays(read, beside).longitude).toBeCloseTo(fromSeries(day).longitude, 4);
    expect(fromDays(read, beside).obliquity).toBeCloseTo(fromSeries(day).obliquity, 4);
  }
});

it("SOLVE-008 the order of calls never changes an answer", async () => {
  const instants = fc.integer({ min: range.start, max: range.end });
  await fc.assert(
    fc.property(fc.array(instants, { minLength: 2, maxLength: 30 }), (order) => {
      const used = dailyNutation(range);
      for (const at of order) fromDays(used, at);
      for (const at of order) {
        expect(fromDays(used, at)).toEqual(fromDays(dailyNutation(range), at));
      }
    }),
    { numRuns: 20 },
  );
});
