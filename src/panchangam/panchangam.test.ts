import { describe, expect, it } from "vitest";
import { type UtcMs, utcMs } from "../units/instant.ts";
import { place } from "../units/place.ts";
import { limbAt, padaAt } from "./limbs.ts";
import { panchangamAt } from "./panchangam.ts";
import { clockworkSky } from "./testing/clockwork-sky.ts";

const HOUR = 3_600_000;
const at = (iso: string): UtcMs => utcMs(Date.parse(iso));

describe("PAN-007 the panchangam of a birth", () => {
  // Tithi 1 begins at 02:00 on Wednesday 4 March 2026, between midnight and sunrise.
  const start = at("2026-03-04T02:00:00Z");
  const sky = clockworkSky({
    sun: { at: start, degrees: 0, perDay: 1 },
    moon: { at: start, degrees: 0, perDay: 13 },
  });
  const equator = place(0, 0);
  const birth = at("2026-03-04T03:00:00Z");
  const found = panchangamAt(sky, equator, () => 0, birth);

  it("takes tithi, nakshatra, yoga and karana from the moment of birth, not from sunrise", () => {
    expect(found.tithi).toEqual({ limb: "tithi", number: 1, start, end: start + 24 * HOUR });
    expect(found.nakshatra).toEqual(limbAt(sky, "nakshatra", birth));
    expect(found.pada).toEqual(padaAt(sky, birth));
    expect(found.yoga).toEqual(limbAt(sky, "yoga", birth));
    expect(found.karana).toEqual({ limb: "karana", number: 1, start, end: start + 12 * HOUR });
  });

  it("takes the weekday and the Tamil date from the Tamil day, which began the day before", () => {
    const TUESDAY = 3;
    expect(found.day).toMatchObject({ kind: "day", vaaram: TUESDAY, date: { month: 12 } });
  });
});
