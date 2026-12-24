import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { Engine, PlaceChoice } from "../present/contract.ts";
import { createEngine } from "./index.ts";
import {
  CHENNAI,
  KASHGAR,
  LONDON,
  LONGYEARBYEN,
  NEW_YORK,
  NOW,
  PLACES,
  REAL_DATA,
} from "./testing/real-data.ts";

type Days = Pick<Engine, "day">;

const DAY = 86_400_000;
const LIMBS = ["tithi", "nakshatra", "yoga", "karana"] as const;

const engine = await englishAt(NOW);

async function englishAt(now: number | string): Promise<Days> {
  const at = typeof now === "string" ? Date.parse(now) : now;
  const made = createEngine({ ...REAL_DATA, now: () => at });
  await made.setLanguage("en");
  return made;
}

describe("the panchangam of a date", () => {
  it("PAN-001 PAN-006 gives the Tamil day that begins on it", async () => {
    expect(await engine.day(CHENNAI, "2026-12-24")).toMatchObject({
      kind: "day",
      calendarDate: "24 December 2026",
      calendarWeekday: "Thursday",
      tamilDate: "Margazhi 9",
      tamilWeekday: "Thursday",
      daysDiffer: false,
      sunrise: "6:27 am",
      tithi: [
        { name: "Pournami", span: "until 6:58 am" },
        { name: "Theipirai Prathamai", span: "from 6:58 am to 25 December, 3:07 am" },
        { name: "Theipirai Dvithiyai" },
      ],
      nakshatra: [{ name: "Thiruvathirai", span: "until 25 December, 1:47 am" }, {}],
      yoga: [{ name: "Shukla" }, {}],
      facts: [],
    });
  });

  it("TIME-005 names both days today before sunrise, and shows the sunrise to come", async () => {
    const early = await englishAt("2026-12-24T05:00:00+05:30");
    const view = await early.day(CHENNAI, "2026-12-24");
    expect(view).toMatchObject({
      calendarDate: "24 December 2026",
      calendarWeekday: "Thursday",
      tamilDate: "Margazhi 8",
      tamilWeekday: "Wednesday",
      daysDiffer: true,
      sunrise: "6:27 am",
    });
    // The nakshatra of the coming day is there too, not only what is running now.
    const whole = await engine.day(CHENNAI, "2026-12-24");
    expect(view.nakshatra.at(-1)?.endUtc).toBe(whole.nakshatra.at(-1)?.endUtc);
    for (const limb of LIMBS) {
      expect(view[limb][0]?.startUtc).toBeLessThanOrEqual(Date.parse("2026-12-24T05:00:00+05:30"));
      expect(view[limb][0]?.endUtc).toBeGreaterThan(Date.parse("2026-12-24T05:00:00+05:30"));
    }
  });

  it("TIME-005 changes at sunrise, and only on the date of today", async () => {
    // SPEC.md section 20: sunrise is at 06:27:36, printed in whole seconds.
    const sunrise = Date.parse("2026-12-24T06:27:36+05:30");
    for (const [step, differ] of [
      [-1500, true],
      [1500, false],
    ] as const) {
      const at = await englishAt(sunrise + step);
      expect((await at.day(CHENNAI, "2026-12-24")).daysDiffer).toBe(differ);
      expect((await at.day(CHENNAI, "2026-12-25")).daysDiffer).toBe(false);
      expect((await at.day(CHENNAI, "2026-12-23")).daysDiffer).toBe(false);
    }
  });

  it("PAN-011 shows the date in Chennai abroad only", async () => {
    const abroad = await Promise.all(
      Array.from({ length: 12 }, (_, month) =>
        engine.day(NEW_YORK, `2026-${String(month + 1).padStart(2, "0")}-25`),
      ),
    );
    const facts = abroad.flatMap((day) => day.facts.map(({ id }) => id));
    expect(facts.filter((id) => id === "dateInChennai").length).toBeGreaterThan(0);
    // A place in India never shows it, whatever name its zone goes by.
    const old = { ...CHENNAI, zone: "Asia/Calcutta" };
    expect((await engine.day(old, "2026-12-24")).facts).toEqual([]);
  });

  it("finds the day where clocks run hours ahead of the Sun", async () => {
    expect(await engine.day(KASHGAR, "2026-12-24")).toMatchObject({
      calendarDate: "24 December 2026",
      calendarWeekday: "Thursday",
      tamilWeekday: "Thursday",
    });
  });

  it("says so where the Sun does not rise, and still gives the limbs of the date", async () => {
    const view = await engine.day(LONGYEARBYEN, "2026-12-24");
    expect(view).toMatchObject({ calendarWeekday: "Thursday", tamilWeekday: "", sunrise: "" });
    expect(view.facts.map(({ id }) => id)).toContain("noSunrise");
    for (const limb of LIMBS) expect(view[limb].length).toBeGreaterThan(0);
  });

  it("TIME-005 names no Tamil day on the first date of a polar summer", async () => {
    // The day that began on the 17th is still running at midnight, but none begins on the 18th.
    const view = await engine.day(LONGYEARBYEN, "2016-04-18");
    expect(view).toMatchObject({ calendarWeekday: "Monday", tamilWeekday: "", daysDiffer: false });
    expect(view.facts.map(({ id }) => id)).toContain("noSunrise");
  });

  it("gives every date from 1900 to 2099 its own weekday, everywhere", async () => {
    const weekday = new Intl.DateTimeFormat("en", { weekday: "long", timeZone: "UTC" });
    const anyDate = fc
      .integer({ min: Date.UTC(1900, 0, 1) / DAY, max: Date.UTC(2099, 11, 31) / DAY })
      .map((days) => new Date(days * DAY));
    await fc.assert(
      fc.asyncProperty(fc.constantFrom(...PLACES), anyDate, async (place: PlaceChoice, date) => {
        const iso = date.toISOString().slice(0, 10);
        const view = await engine.day(place, iso);
        expect(view.calendarWeekday).toBe(weekday.format(date));
        expect(["", view.calendarWeekday]).toContain(view.tamilWeekday);
        expect(view.daysDiffer).toBe(false);
        for (const limb of LIMBS) {
          view[limb].forEach((one, i) => {
            expect(one.endUtc).toBeGreaterThan(one.startUtc);
            if (i > 0) expect(one.startUtc).toBe(view[limb][i - 1]?.endUtc);
          });
        }
      }),
      { numRuns: 300 },
    );
  });

  it.each(["2026-02-30", "1899-12-31", "2100-01-01", "24-12-2026", ""])(
    "TIME-003 refuses %s",
    async (date) => {
      await expect(engine.day(CHENNAI, date)).rejects.toThrow(RangeError);
    },
  );

  it("refuses a zone that does not exist", async () => {
    await expect(engine.day({ ...LONDON, zone: "Mars/Base" }, "2026-12-24")).rejects.toThrow(
      "not a time zone",
    );
  });
});
