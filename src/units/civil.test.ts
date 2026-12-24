import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  addDays,
  type CivilDate,
  civilDate,
  clockTime,
  dayNumber,
  localAt,
  WEEKDAYS,
  wallMs,
  weekdayOf,
} from "./civil.ts";

const FIRST_DAY = -25_567;
const LAST_DAY = 47_481;

// The Gregorian calendar written out by hand, as a slow twin of the code under test.
function* everyDay(): Generator<[number, number, number]> {
  for (let year = 1900; year <= 2099; year++) {
    const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
    const lengths = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    for (const [index, length] of lengths.entries()) {
      for (let day = 1; day <= length; day++) yield [year, index + 1, day];
    }
  }
}

describe("TIME-003 dates from 1900-01-01 to 2099-12-31", () => {
  it("accepts the first and last day and refuses the days beside them", () => {
    expect(civilDate(1900, 1, 1)).toEqual({ year: 1900, month: 1, day: 1 });
    expect(civilDate(2099, 12, 31)).toEqual({ year: 2099, month: 12, day: 31 });
    expect(() => civilDate(1899, 12, 31)).toThrow(RangeError);
    expect(() => civilDate(2100, 1, 1)).toThrow(RangeError);
  });

  it.each([
    [1900, 2, 29],
    [2023, 2, 29],
    [2024, 2, 30],
    [2026, 4, 31],
    [2026, 13, 1],
    [2026, 0, 1],
    [2026, 1, 0],
    [2026, 1, 1.5],
    [2026, 1.5, 1],
    [2026.5, 1, 1],
    [Number.NaN, 1, 1],
    [2026, 1, Number.POSITIVE_INFINITY],
  ])("refuses %s-%s-%s, which is not a day", (year, month, day) => {
    expect(() => civilDate(year, month, day)).toThrow(RangeError);
  });

  it("refuses to step over either end", () => {
    expect(addDays(civilDate(2099, 12, 30), 1)).toEqual(civilDate(2099, 12, 31));
    expect(() => addDays(civilDate(2099, 12, 31), 1)).toThrow(RangeError);
    expect(() => addDays(civilDate(1900, 1, 1), -1)).toThrow(RangeError);
    expect(() => addDays(civilDate(2026, 1, 1), 0.5)).toThrow(RangeError);
    expect(() => addDays(civilDate(2026, 1, 1), Number.NaN)).toThrow(RangeError);
  });

  it("numbers every day of the range in order, with the right weekday", () => {
    let expected = FIRST_DAY;
    // 1900-01-01 was a Monday.
    let weekday = 1;
    for (const [year, month, day] of everyDay()) {
      const date = civilDate(year, month, day);
      if (dayNumber(date) !== expected || weekdayOf(date) !== WEEKDAYS[weekday]) {
        expect.fail(`${year}-${month}-${day} is day ${dayNumber(date)}, ${weekdayOf(date)}`);
      }
      expected += 1;
      weekday = (weekday + 1) % 7;
    }
    expect(expected - 1).toBe(LAST_DAY);
  });
});

describe("TIME-001 local dates and times", () => {
  // Day numbers and weekdays from Python's datetime module.
  it.each([
    [1970, 1, 1, 0, "thursday"],
    [2000, 2, 29, 11_016, "tuesday"],
    [2026, 12, 24, 20_811, "thursday"],
    [2099, 12, 31, LAST_DAY, "thursday"],
  ] as const)("knows %i-%i-%i", (year, month, day, number, weekday) => {
    expect(dayNumber(civilDate(year, month, day))).toBe(number);
    expect(weekdayOf(civilDate(year, month, day))).toBe(weekday);
  });

  it("moves by whole days and comes back", async () => {
    const day = fc.integer({ min: FIRST_DAY, max: LAST_DAY });
    await fc.assert(
      fc.property(day, day, (from, to) => {
        const start = addDays(civilDate(1970, 1, 1), from);
        const end = addDays(start, to - from);
        expect(dayNumber(end)).toBe(to);
        expect(addDays(end, from - to)).toEqual(start);
      }),
    );
  });

  it("accepts the first and last millisecond of a day", () => {
    expect(clockTime(0, 0)).toEqual({ hour: 0, minute: 0, second: 0, millisecond: 0 });
    expect(clockTime(23, 59, 59, 999).millisecond).toBe(999);
  });

  it.each([
    [24, 0, 0, 0],
    [-1, 0, 0, 0],
    [0, 60, 0, 0],
    [0, -1, 0, 0],
    [0, 0, 60, 0],
    [0, 0, 0, 1000],
    [0, 0.5, 0, 0],
    [Number.NaN, 0, 0, 0],
  ])("refuses %s:%s:%s.%s, which no clock shows", (hour, minute, second, millisecond) => {
    expect(() => clockTime(hour, minute, second, millisecond)).toThrow(RangeError);
  });

  it("counts milliseconds on the wall clock and reads them back", async () => {
    const local = { date: civilDate(1969, 12, 31), time: clockTime(23, 59, 59, 999) };
    expect(wallMs(local)).toBe(-1);
    await fc.assert(
      fc.property(
        fc.integer({ min: FIRST_DAY * 86_400_000, max: (LAST_DAY + 1) * 86_400_000 - 1 }),
        (wall) => {
          expect(wallMs(localAt(wall))).toBe(wall);
        },
      ),
    );
  });
});

it("NUM-004 does not take a plain object for a date that was checked", () => {
  // @ts-expect-error Only civilDate() makes a CivilDate, so 30 February cannot pass as one.
  const unchecked: CivilDate = { year: 2026, month: 2, day: 30 };
  expect(() => civilDate(unchecked.year, unchecked.month, unchecked.day)).toThrow(RangeError);
});
