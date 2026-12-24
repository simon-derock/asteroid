import { describe, expect, it } from "vitest";
import { syntheticSky } from "../../tests/support/synthetic-sky.ts";
import type { Sky } from "../ephemeris/sky.ts";
import { type UtcMs, utcMs } from "../units/instant.ts";
import { type Place, place } from "../units/place.ts";
import { addDays, type CivilDate, dayNumber } from "../units/zone-index.ts";
import { tamilMonthStart } from "./month-start.ts";
import type { NoSunrise } from "./sunrise.ts";
import { datedTamilDayAt } from "./tamil-date.ts";
import { clockworkSky } from "./testing/clockwork-sky.ts";

const HOUR = 3_600_000;
const DAY = 86_400_000;
const THAI = 10;
const at = (iso: string): UtcMs => utcMs(Date.parse(iso));

const chennai = { where: place(13.0827, 80.2707), clock: () => 5.5 * HOUR };
const newYork = { where: place(40.7, -74), clock: () => -5 * HOUR };
const sydney = { where: place(-33.9, 151.2), clock: () => 10 * HOUR };

/** A Sun that needs a real year for its round and enters Magaram at a given instant. */
const enteringMagaram = (entry: string) =>
  clockworkSky({ sun: { at: at(entry), degrees: 270, perDay: 360 / 365.2564 } });

function started(found: CivilDate | NoSunrise): CivilDate {
  if ("kind" in found) throw new Error(`the Sun ${found.sun}`);
  return found;
}

describe("PAN-008 the local date on which a Tamil month begins", () => {
  it("is the day of the sign change before sunset, and the next day after it", () => {
    // The Sun sets in Chennai at about 18:11 on the clock when it stands over the equator.
    const { where, clock } = chennai;
    const before = enteringMagaram("2026-01-14T15:00:00+05:30");
    const after = enteringMagaram("2026-01-14T21:00:00+05:30");
    const thai = (sky: Sky) => tamilMonthStart(sky, where, clock, THAI, 2026);
    expect(thai(before)).toEqual({ year: 2026, month: 1, day: 14 });
    expect(thai(after)).toEqual({ year: 2026, month: 1, day: 15 });
  });

  it("follows the sunset and the calendar of the place", () => {
    // 14 January, 20:30 in Chennai, 10:00 in New York and 15 January, 01:00 in Sydney.
    const sky = enteringMagaram("2026-01-14T15:00:00Z");
    const thaiIn = ({ where, clock }: typeof chennai) =>
      started(tamilMonthStart(sky, where, clock, THAI, 2026)).day;
    expect([thaiIn(newYork), thaiIn(chennai), thaiIn(sydney)]).toEqual([14, 15, 15]);
  });

  it.each([
    ["Chennai", chennai],
    ["New York", newYork],
    ["Sydney", sydney],
  ])("agrees with the Tamil date of that day and the day before in %s", (_, { where, clock }) => {
    const sky = syntheticSky();
    const dateOn = (date: CivilDate, from: Place) => {
      const noon = utcMs(dayNumber(date) * DAY + 12 * HOUR - clock());
      const found = datedTamilDayAt(sky, from, clock, noon);
      if (found.kind === "noSunrise") throw new Error("no sunrise");
      return found.date;
    };
    for (let month = 1; month <= 12; month++) {
      const first = started(tamilMonthStart(sky, where, clock, month, 2031));
      expect(first.year).toBe(2031);
      expect(dateOn(first, where)).toMatchObject({ month, day: 1 });
      const old = month === 1 ? 12 : month - 1;
      expect(dateOn(addDays(first, -1), where)).toMatchObject({ month: old });
    }
  });

  it("works in the first and the last year, for all twelve months", () => {
    const { where, clock } = chennai;
    const sky = enteringMagaram("2000-01-14T12:00:00Z");
    for (const year of [1900, 2099]) {
      for (let month = 1; month <= 12; month++) {
        expect(started(tamilMonthStart(sky, where, clock, month, year)).year).toBe(year);
      }
    }
  });

  it("refuses a month or a year that does not exist here", () => {
    const { where, clock } = chennai;
    const sky = enteringMagaram("2026-01-14T15:00:00Z");
    for (const [month, year] of [
      [0, 2026],
      [13, 2026],
      [1.5, 2026],
      [1, 1899],
      [1, 2100],
      [1, 2026.5],
    ] as const) {
      expect(() => tamilMonthStart(sky, where, clock, month, year)).toThrow(RangeError);
    }
  });

  it("says so when the Sun does not rise there on that day", () => {
    const sky = clockworkSky({
      sun: { at: at("2026-06-21T00:00:00Z"), degrees: 90, perDay: 360 / 365.2564 },
      obliquity: 23.44,
    });
    const found = tamilMonthStart(sky, place(75, 0), () => 0, 4, 2026);
    expect(found).toEqual({ kind: "noSunrise", sun: "staysUp" });
  });
});
