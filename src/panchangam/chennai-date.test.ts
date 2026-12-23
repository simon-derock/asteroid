import { describe, expect, it } from "vitest";
import { type UtcMs, utcMs } from "../units/instant.ts";
import { place } from "../units/place.ts";
import { chennaiDateIfDifferent } from "./chennai-date.ts";
import { clockworkSky } from "./testing/clockwork-sky.ts";

const HOUR = 3_600_000;
const [MARGAZHI, THAI] = [9, 10];
const at = (iso: string): UtcMs => utcMs(Date.parse(iso));

const newYork = { where: place(0, -75), clock: () => -5 * HOUR };
const sydney = { where: place(0, 150), clock: () => 10 * HOUR };
const madurai = { where: place(0, 78), clock: () => 5.5 * HOUR };

// On the equator the Sun sets at 18:03 local solar time: at 08:03 UTC in Sydney, 12:42 in
// Chennai (which is close enough to the equator here) and 23:03 in New York.
function inChennai(city: typeof newYork, entry: string, now: string) {
  const sky = clockworkSky({ sun: { at: at(entry), degrees: 270, perDay: 1 } });
  return chennaiDateIfDifferent(sky, city.where, city.clock, at(now));
}

describe("PAN-011 the Tamil date in Chennai beside the local one", () => {
  it("is given when the month begins a day earlier in New York", () => {
    // The Sun enters Magaram after sunset in Chennai and before sunset in New York.
    const entry = "2026-03-04T15:00:00Z";
    expect(inChennai(newYork, entry, "2026-03-04T12:00:00-05:00")).toMatchObject({
      month: MARGAZHI,
    });
    expect(inChennai(newYork, entry, "2026-03-05T12:00:00-05:00")).toMatchObject({
      month: THAI,
      day: 1,
    });
    expect(inChennai(newYork, entry, "2026-03-10T12:00:00-05:00")).toMatchObject({
      month: THAI,
      day: 6,
    });
  });

  it("is given when the month begins a day later in Sydney", () => {
    const entry = "2026-03-04T10:00:00Z";
    expect(inChennai(sydney, entry, "2026-03-04T12:00:00+10:00")).toMatchObject({
      month: THAI,
      day: 1,
    });
  });

  it("is left out when both dates are the same", () => {
    expect(inChennai(newYork, "2026-03-04T10:00:00Z", "2026-03-04T12:00:00-05:00")).toBeNull();
    expect(inChennai(sydney, "2026-03-04T15:00:00Z", "2026-03-10T12:00:00+10:00")).toBeNull();
    expect(inChennai(madurai, "2026-03-04T10:00:00Z", "2026-03-04T12:00:00+05:30")).toBeNull();
  });

  it("compares the same calendar date, also between midnight and sunrise", () => {
    // It is the 5th in New York, but its Tamil day began on the 4th, when Thai began there.
    const entry = "2026-03-04T15:00:00Z";
    expect(inChennai(newYork, entry, "2026-03-05T03:00:00-05:00")).toMatchObject({
      month: MARGAZHI,
    });
  });

  it("is given where the Sun does not rise, because there is no local date", () => {
    const sky = clockworkSky({
      sun: { at: at("2026-03-04T10:00:00Z"), degrees: 90, perDay: 1 },
      obliquity: 23.44,
    });
    const found = chennaiDateIfDifferent(
      sky,
      place(80, 20),
      () => HOUR,
      at("2026-03-04T12:00:00Z"),
    );
    expect(found).toMatchObject({ kind: "tamilDate", month: 4, day: 1 });
  });
});
