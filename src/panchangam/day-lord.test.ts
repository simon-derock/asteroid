import { describe, expect, it } from "vitest";
import { type UtcMs, utcMs } from "../units/instant.ts";
import { place } from "../units/place.ts";
import { type DayLord, dayLordAt } from "./day-lord.ts";
import type { NoSunrise } from "./sunrise.ts";
import { clockworkSky } from "./testing/clockwork-sky.ts";

const DAY = 86_400_000;
const sky = clockworkSky();
const equator = place(0, 0);
const utc = () => 0;
const at = (iso: string): UtcMs => utcMs(Date.parse(iso));

function lordAt(instant: UtcMs): DayLord {
  const found: DayLord | NoSunrise = dayLordAt(sky, equator, utc, instant);
  if (found.kind === "noSunrise") throw new Error(`the Sun ${found.sun}`);
  return found;
}

describe("PAN-010 the day lord follows the Tamil day", () => {
  it("names the seven lords from Sunday to Saturday", () => {
    // 1 March 2026 is a Sunday.
    const lords = Array.from(
      { length: 7 },
      (_, i) => lordAt(utcMs(at("2026-03-01T12:00:00Z") + i * DAY)).lord,
    );
    expect(lords).toEqual(["sun", "moon", "mars", "mercury", "jupiter", "venus", "saturn"]);
  });

  it("keeps Tuesday's lord until the very sunrise of Wednesday", () => {
    const noon = lordAt(at("2026-03-04T12:00:00Z"));
    expect(lordAt(at("2026-03-04T00:00:00Z")).lord).toBe("mars");
    expect(lordAt(utcMs(noon.start - 1)).lord).toBe("mars");
    expect(lordAt(noon.start).lord).toBe("mercury");
    expect(lordAt(at("2026-03-05T00:00:00Z")).lord).toBe("mercury");
  });

  it("tells the daylight from the night, and where each starts and ends", () => {
    const daylight = lordAt(at("2026-03-04T12:00:00Z"));
    const night = lordAt(daylight.end);
    expect(daylight.half).toBe("day");
    expect(lordAt(utcMs(daylight.end - 1))).toEqual(daylight);
    expect(night).toMatchObject({ half: "night", lord: "mercury", start: daylight.end });
    expect(lordAt(utcMs(night.end - 1))).toEqual(night);
    expect(lordAt(night.end)).toMatchObject({ half: "day", lord: "jupiter", start: night.end });
  });

  it("names no lord where the Sun does not rise", () => {
    const north = clockworkSky({
      sun: { at: at("2026-03-04T00:00:00Z"), degrees: 90, perDay: 0 },
      obliquity: 20,
    });
    const found = dayLordAt(north, place(-80, 0), utc, at("2026-03-04T12:00:00Z"));
    expect(found).toEqual({ kind: "noSunrise", sun: "staysDown" });
  });
});
