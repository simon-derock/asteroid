import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { utcMs } from "../units/instant.ts";
import { place } from "../units/place.ts";
import {
  civilDate,
  clockTime,
  findZone,
  instantOf,
  offsetAt,
  readZoneData,
} from "../units/zone-index.ts";
import { daysAt } from "./days-shown.ts";
import { clockworkSky } from "./testing/clockwork-sky.ts";

const file = new URL("../../data/zones/zones.json", import.meta.url);
const zone = findZone(readZoneData(JSON.parse(readFileSync(file, "utf8"))), "Asia/Kolkata");

it("TIME-005 a birth before sunrise on 1 January 1900 belongs to 31 December 1899", () => {
  if (!zone) throw new Error("no zone");
  const at = instantOf({ date: civilDate(1900, 1, 1), time: clockTime(3, 0) }, zone);
  if (at.kind !== "one") throw new Error(`the local time is ${at.kind}`);
  // The Sun enters Magaram two weeks later, so this is in the middle of Margazhi.
  const entry = utcMs(Date.UTC(1900, 0, 14));
  const sky = clockworkSky({ sun: { at: entry, degrees: 270, perDay: 1 } });

  const shown = daysAt(sky, place(13.0827, 80.2707), (ms) => offsetAt(ms, zone), at.instant);
  const [MONDAY, SUNDAY] = [2, 1];
  expect(shown.calendarWeekday).toBe(MONDAY);
  expect(shown.differ).toBe(true);
  expect(shown.tamil).toMatchObject({ kind: "day", vaaram: SUNDAY, date: { month: 9 } });
});
