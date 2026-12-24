import { describe, expect, it } from "vitest";
import { addDays, addMonths, isoDate, partsOf, wallClock } from "./dates.ts";
import { spanFrom } from "./look.ts";

describe("dates", () => {
  it("TIME-003 accepts the first and last day of the range and nothing outside it", () => {
    expect(isoDate(1899, 12, 31)).toBeUndefined();
    expect(isoDate(1900, 1, 1)).toBe("1900-01-01");
    expect(isoDate(2099, 12, 31)).toBe("2099-12-31");
    expect(isoDate(2100, 1, 1)).toBeUndefined();
  });

  it("refuses days that do not exist", () => {
    expect(isoDate(2027, 2, 29)).toBeUndefined();
    expect(isoDate(2028, 2, 29)).toBe("2028-02-29");
    expect(isoDate(2027, 4, 31)).toBeUndefined();
    expect(isoDate(2027, 13, 1)).toBeUndefined();
    expect(isoDate(2027, 0, 1)).toBeUndefined();
    expect(isoDate(Number.NaN, 1, 1)).toBeUndefined();
  });

  it("knows the weekday", () => {
    expect(partsOf("2026-12-24")).toEqual({ year: 2026, month: 12, day: 24, weekday: 4 });
  });

  it("TIME-003 stops at both ends when it moves by days or months", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2099-12-31", 1)).toBe("2099-12-31");
    expect(addDays("1900-01-01", -1)).toBe("1900-01-01");
    expect(addMonths("2099-06-01", 12)).toBe("2099-12-31");
  });

  it("keeps to the end of a shorter month", () => {
    expect(addMonths("2026-11-30", 3)).toBe("2027-02-28");
    expect(addMonths("2026-12-31", 12)).toBe("2027-12-31");
  });

  it("covers a whole year without counting the same day twice", () => {
    expect(spanFrom("2026-12-24", "year")).toEqual({
      span: "year",
      from: "2026-12-24",
      to: "2027-12-23",
    });
  });

  it("reads the clock on the wall at another place", () => {
    const at = Date.UTC(2026, 11, 23, 20, 5);
    expect(wallClock(at, "Asia/Kolkata")).toEqual({ date: "2026-12-24", hour: 1, time: "01:35" });
    expect(wallClock(at, "Europe/London")).toEqual({ date: "2026-12-23", hour: 20, time: "20:05" });
  });
});
