import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { civilDate, clockTime, type LocalTime, localAt } from "./civil.ts";
import { type UtcMs, utcMs } from "./instant.ts";
import { instantOf, localTimeAt, offsetAt, type Zone } from "./zone.ts";
import { findZone, readZoneData } from "./zone-data.ts";

const file = readFileSync(new URL("../../data/zones/zones.json", import.meta.url));
const manifest = JSON.parse(
  readFileSync(new URL("../../data/zones/manifest.json", import.meta.url), "utf8"),
);
const data = readZoneData(JSON.parse(file.toString("utf8")));
const everyZone = [...data.zones.keys()].map(zoneNamed);

const HOUR = 3_600_000;
const FIRST_WALL = Date.UTC(1900, 0, 1);
const LAST_WALL = Date.UTC(2100, 0, 1) - 1;

function zoneNamed(name: string): Zone {
  const zone = findZone(data, name);
  if (!zone) throw new Error(`no zone ${name}`);
  return zone;
}

/** Reads "2026-03-08 02:30" with optional seconds and milliseconds. */
function local(text: string): LocalTime {
  const [year = 0, month = 0, day = 0, hour = 0, minute = 0, second = 0, ms = 0] = text
    .split(/[-T :.]/)
    .map(Number);
  return { date: civilDate(year, month, day), time: clockTime(hour, minute, second, ms) };
}

function utc(text: string): UtcMs {
  return utcMs(Date.parse(text));
}

function isoOffset(text: string): number {
  const [hours = 0, minutes = 0, seconds = 0] = text.slice(1).split(":").map(Number);
  return (text.startsWith("-") ? -1 : 1) * ((hours * 60 + minutes) * 60 + seconds) * 1000;
}

const one = (instant: string) => ({ kind: "one", instant: utc(instant) });
const repeated = (first: string, second: string) => ({
  kind: "repeated",
  first: utc(first),
  second: utc(second),
});
const skipped = (withOldOffset: string, withNewOffset: string) => ({
  kind: "skipped",
  withOldOffset: utc(withOldOffset),
  withNewOffset: utc(withNewOffset),
});

describe("TIME-001 local time to instant and back", () => {
  // Offsets and dates as the IANA source file states them in words and numbers.
  it.each([
    ["Asia/Kolkata", "1905-12-31 23:59:59", "+05:21:10", "Madras time"],
    ["Asia/Kolkata", "1906-01-01 00:08:50", "+05:30", "Indian standard time"],
    ["Asia/Kolkata", "1941-09-30 23:59:59", "+05:30", "before the war hour"],
    ["Asia/Kolkata", "1941-10-01 01:00", "+06:30", "first war hour"],
    ["Asia/Kolkata", "1942-07-01 12:00", "+05:30", "summer of 1942"],
    ["Asia/Kolkata", "1944-01-01 12:00", "+06:30", "second war hour"],
    ["Asia/Kolkata", "1945-10-15 00:00", "+05:30", "after the war hour"],
    ["Asia/Kolkata", "2026-12-24 05:00", "+05:30", "today"],
    ["Asia/Kathmandu", "1985-12-31 23:59", "+05:30", "before the quarter hour"],
    ["Asia/Kathmandu", "2026-12-24 05:00", "+05:45", "a 45 minute offset"],
    ["Africa/Monrovia", "1972-01-06 23:59", "-00:44:30", "an offset with seconds"],
    ["Europe/London", "2026-07-01 12:00", "+01:00", "British summer time"],
    ["America/New_York", "2026-07-01 12:00", "-04:00", "Eastern daylight time"],
    ["America/New_York", "2099-07-01 12:00", "-04:00", "the last summer of the range"],
  ])("%s at %s is %s: %s", (name, text, offset) => {
    const instant = utc(`${new Date(Date.parse(`${text}Z`) - isoOffset(offset)).toISOString()}`);
    expect(instantOf(local(text), zoneNamed(name))).toEqual({ kind: "one", instant });
    expect(localTimeAt(instant, zoneNamed(name))).toEqual({
      ...local(text),
      offsetMs: isoOffset(offset),
    });
  });

  it("finds a zone by its old name, and nothing by a wrong one", () => {
    expect(findZone(data, "Asia/Calcutta")).toEqual(zoneNamed("Asia/Kolkata"));
    for (const name of ["", "asia/kolkata", "Asia/Chennai", "constructor", "__proto__"]) {
      expect(findZone(data, name)).toBeUndefined();
    }
    for (const name of data.links.keys()) expect(findZone(data, name)).toBeDefined();
  });

  it("returns to the same instant from any local time it shows", async () => {
    await fc.assert(
      fc.property(
        fc.constantFrom(...everyZone),
        fc.integer({ min: FIRST_WALL + 16 * HOUR, max: LAST_WALL - 16 * HOUR }),
        (zone, value) => {
          const at = utcMs(value);
          expect(instantsIn(instantOf(localTimeAt(at, zone), zone))).toContain(at);
        },
      ),
      { numRuns: 5000 },
    );
  });

  it("returns to the same instant just before and at every change of every zone", () => {
    for (const zone of everyZone) {
      for (const { start } of zone.periods.slice(1)) {
        for (const at of [utcMs(start - 1), start]) {
          if (at < FIRST_WALL + 16 * HOUR) continue;
          if (!instantsIn(instantOf(localTimeAt(at, zone), zone)).includes(at)) {
            expect.fail(`${zone.name} does not return to ${at}`);
          }
        }
      }
    }
  });

  it("reads the file that the manifest describes", () => {
    expect(createHash("sha256").update(file).digest("hex")).toBe(manifest.sha256);
    expect(data.version).toBe(manifest.version);
  });
});

describe("TIME-001 and TIME-002 agree with Python's zoneinfo", () => {
  // Both sides read the same IANA release, so this checks the code and not the data.
  const lines = readFileSync(new URL("./zone-samples.txt", import.meta.url), "utf8").trim();
  const [version, ...rows] = lines.split("\n");
  let zone: Zone | undefined;
  let count = 0;
  const wrong: string[] = [];
  for (const row of rows) {
    const words = row.split(" ");
    if (words.length === 1) zone = zoneNamed(row);
    else {
      count++;
      if (!zone || !sampleHolds(zone, words)) wrong.push(`${zone?.name}: ${row}`);
    }
  }

  it("for every stored sample", () => {
    expect(version).toBe(`version ${data.version}`);
    expect(count).toBe(everyZone.length * 7);
    expect(wrong).toEqual([]);
  });
});

function sampleHolds(zone: Zone, [question, ...words]: string[]): boolean {
  if (question === "at") {
    const [at, shown = "", offset] = words;
    const found = localTimeAt(utcMs(Number(at) * 1000), zone);
    const { offsetMs, ...clock } = found;
    return offsetMs === Number(offset) * 1000 && sameLocal(clock, local(shown));
  }
  const [shown = "", kind, ...instants] = words;
  const found = instantOf(local(shown), zone);
  const expected = instants.map((at) => Number(at) * 1000);
  const actual =
    found.kind === "skipped" ? [found.withOldOffset, found.withNewOffset] : instantsIn(found);
  return found.kind === kind && String(actual) === String(expected);
}

function sameLocal(a: LocalTime, b: LocalTime): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

function instantsIn(match: ReturnType<typeof instantOf>): UtcMs[] {
  switch (match.kind) {
    case "one":
      return [match.instant];
    case "repeated":
      return [match.first, match.second];
    case "skipped":
      return [];
  }
}

describe("TIME-002 a clock change is never resolved silently", () => {
  it.each([
    // New York, 8 March 2026: 02:00 becomes 03:00.
    ["America/New_York", "2026-03-08 01:59:59.999", one("2026-03-08T06:59:59.999Z")],
    ["America/New_York", "2026-03-08 02:00", skipped("2026-03-08T07:00Z", "2026-03-08T06:00Z")],
    [
      "America/New_York",
      "2026-03-08 02:59:59.999",
      skipped("2026-03-08T07:59:59.999Z", "2026-03-08T06:59:59.999Z"),
    ],
    ["America/New_York", "2026-03-08 03:00", one("2026-03-08T07:00Z")],
    // New York, 1 November 2026: 02:00 becomes 01:00.
    ["America/New_York", "2026-11-01 00:59:59.999", one("2026-11-01T04:59:59.999Z")],
    ["America/New_York", "2026-11-01 01:00", repeated("2026-11-01T05:00Z", "2026-11-01T06:00Z")],
    [
      "America/New_York",
      "2026-11-01 01:59:59.999",
      repeated("2026-11-01T05:59:59.999Z", "2026-11-01T06:59:59.999Z"),
    ],
    ["America/New_York", "2026-11-01 02:00", one("2026-11-01T07:00Z")],
    // London, 29 March and 25 October 2026.
    ["Europe/London", "2026-03-29 00:59:59.999", one("2026-03-29T00:59:59.999Z")],
    ["Europe/London", "2026-03-29 01:00", skipped("2026-03-29T01:00Z", "2026-03-29T00:00Z")],
    ["Europe/London", "2026-03-29 02:00", one("2026-03-29T01:00Z")],
    ["Europe/London", "2026-10-25 00:59:59.999", one("2026-10-24T23:59:59.999Z")],
    ["Europe/London", "2026-10-25 01:30", repeated("2026-10-25T00:30Z", "2026-10-25T01:30Z")],
    ["Europe/London", "2026-10-25 02:00", one("2026-10-25T02:00Z")],
    // India, 1 January 1906: Madras time was 8 minutes 50 seconds behind the new standard.
    ["Asia/Kolkata", "1906-01-01 00:00", skipped("1905-12-31T18:38:50Z", "1905-12-31T18:30Z")],
    [
      "Asia/Kolkata",
      "1906-01-01 00:08:49.999",
      skipped("1905-12-31T18:47:39.999Z", "1905-12-31T18:38:49.999Z"),
    ],
    // India moved its clocks forward twice and back twice during the war.
    ["Asia/Kolkata", "1941-10-01 00:30", skipped("1941-09-30T19:00Z", "1941-09-30T18:00Z")],
    ["Asia/Kolkata", "1942-05-14 22:59:59.999", one("1942-05-14T16:29:59.999Z")],
    ["Asia/Kolkata", "1942-05-14 23:30", repeated("1942-05-14T17:00Z", "1942-05-14T18:00Z")],
    ["Asia/Kolkata", "1942-05-15 00:00", one("1942-05-14T18:30Z")],
    ["Asia/Kolkata", "1942-09-01 00:30", skipped("1942-08-31T19:00Z", "1942-08-31T18:00Z")],
    ["Asia/Kolkata", "1945-10-14 23:30", repeated("1945-10-14T17:00Z", "1945-10-14T18:00Z")],
    // Kathmandu gained a quarter of an hour at the start of 1986.
    [
      "Asia/Kathmandu",
      "1986-01-01 00:14:59.999",
      skipped("1985-12-31T18:44:59.999Z", "1985-12-31T18:29:59.999Z"),
    ],
    ["Asia/Kathmandu", "1986-01-01 00:15", one("1985-12-31T18:30Z")],
    // Samoa went from 29 to 31 December 2011.
    ["Pacific/Apia", "2011-12-29 23:59:59.999", one("2011-12-30T09:59:59.999Z")],
    ["Pacific/Apia", "2011-12-30 00:00", skipped("2011-12-30T10:00Z", "2011-12-29T10:00Z")],
    [
      "Pacific/Apia",
      "2011-12-30 23:59:59.999",
      skipped("2011-12-31T09:59:59.999Z", "2011-12-30T09:59:59.999Z"),
    ],
    ["Pacific/Apia", "2011-12-31 00:00", one("2011-12-30T10:00Z")],
  ])("%s %s", (name, text, expected) => {
    expect(instantOf(local(text), zoneNamed(name))).toEqual(expected);
  });

  it("offers 01:30 and 03:30 for 02:30, as the spec says", () => {
    const zone = zoneNamed("America/New_York");
    const found = instantOf(local("2026-03-08 02:30"), zone);
    if (found.kind !== "skipped") return expect.fail(found.kind);
    expect(localTimeAt(found.withNewOffset, zone)).toMatchObject(local("2026-03-08 01:30"));
    expect(localTimeAt(found.withOldOffset, zone)).toMatchObject(local("2026-03-08 03:30"));
  });

  it("agrees with a slow search that tries every offset the zone ever used", async () => {
    const nearAChange = fc.constantFrom(...everyZone).chain((zone) =>
      fc.record({
        zone: fc.constant(zone),
        period: fc.constantFrom(...zone.periods),
        shift: fc.integer({ min: -26 * HOUR, max: 26 * HOUR }),
      }),
    );
    await fc.assert(
      fc.property(nearAChange, ({ zone, period, shift }) => {
        const wall = Math.min(Math.max(period.start + shift, FIRST_WALL), LAST_WALL);
        const offsets = new Set(zone.periods.map(({ offsetMs }) => offsetMs));
        const expected = [...offsets]
          .filter((offsetMs) => offsetAt(utcMs(wall - offsetMs), zone) === offsetMs)
          .map((offsetMs) => wall - offsetMs)
          .sort((a, b) => a - b);
        const found = instantOf(localAt(wall), zone);
        expect(instantsIn(found)).toEqual(expected);
        if (found.kind !== "skipped") return;
        // One choice lies on each side of the gap, as far from the typed time as the clock moved.
        const early = found.withNewOffset + offsetAt(found.withNewOffset, zone);
        const late = found.withOldOffset + offsetAt(found.withOldOffset, zone);
        expect(early).toBeLessThan(wall);
        expect(late).toBeGreaterThan(wall);
        expect(late - wall).toBe(wall - early);
      }),
      { numRuns: 5000 },
    );
  });
});

describe("TIME-003 the range ends", () => {
  it("covers the first and last millisecond in every zone, and nothing beyond", () => {
    for (const zone of everyZone) {
      for (const [wall, beyond] of [
        [FIRST_WALL, -1],
        [LAST_WALL, 1],
      ] as const) {
        const found = instantOf(localAt(wall), zone);
        // Cocos moved its clock forward in the first minutes of 1900.
        expect(found.kind).toBe(
          zone.name === "Indian/Cocos" && wall === FIRST_WALL ? "skipped" : "one",
        );
        if (found.kind !== "one") continue;
        expect(localTimeAt(found.instant, zone)).toMatchObject(localAt(wall));
        expect(() => localTimeAt(utcMs(found.instant + beyond), zone)).toThrow(RangeError);
      }
    }
  });

  it("knows the clock in Chennai a little outside the range, but not far outside", () => {
    const chennai = zoneNamed("Asia/Kolkata");
    expect(offsetAt(utc("1899-11-27T00:00Z"), chennai)).toBe(isoOffset("+05:21:10"));
    expect(offsetAt(data.range.start, chennai)).toBe(isoOffset("+05:21:10"));
    expect(offsetAt(utcMs(data.range.end - 1), chennai)).toBe(isoOffset("+05:30"));
    expect(() => offsetAt(utcMs(data.range.start - 1), chennai)).toThrow(RangeError);
    expect(() => offsetAt(data.range.end, chennai)).toThrow(RangeError);
  });
});

it("TIME-004 counts UTC without leap seconds, so every UTC day has the same length", () => {
  const zone = zoneNamed("Etc/UTC");
  // A leap second was added at the end of 2016-12-31.
  const [day] = instantsIn(instantOf(local("2016-12-31 00:00"), zone));
  const [next] = instantsIn(instantOf(local("2017-01-01 00:00"), zone));
  expect(day).toBe(utc("2016-12-31T00:00Z"));
  expect(next).toBe(utcMs((day ?? 0) + 24 * HOUR));
});

it("NUM-004 keeps local times and instants apart", () => {
  const zone = zoneNamed("Etc/UTC");
  // @ts-expect-error An instant is not a local time.
  expect(() => instantOf(utcMs(0), zone)).toThrow();
  // @ts-expect-error A local time is not an instant.
  expect(() => localTimeAt(local("2026-01-01 00:00"), zone)).toThrow();
});

describe("TIME-001 zone data is checked when it is read", () => {
  const good = { version: "x", start: 0, end: 1000, zones: { A: "0 5k0|1|1s" }, links: { B: "A" } };

  it("reads a small table", () => {
    const small = readZoneData(good);
    expect(findZone(small, "B")).toEqual({
      name: "A",
      periods: [
        { start: 0, end: 64_000, offsetMs: 0 },
        { start: 64_000, end: 1_000_000, offsetMs: 7_200_000 },
      ],
    });
  });

  it.each([
    ["nothing", null],
    ["a list", []],
    ["no version", { ...good, version: 1 }],
    ["no start", { ...good, start: "0" }],
    ["an end before the start", { ...good, end: -1 }],
    ["zones that are not text", { ...good, zones: { A: 5 } }],
    ["no links", { ...good, links: undefined }],
    ["a link to nothing", { ...good, links: { B: "C" } }],
  ])("refuses %s", (_, bad) => {
    expect(() => readZoneData(bad)).toThrow(RangeError);
  });

  it.each([
    "",
    "0",
    "0||1",
    "0 1s|1|",
    "0 1s|2|1s",
    "0 1s|1|x!",
    "0 1s|1|1s|",
    "0 1s|11|1s 0",
    "0 1s|1|zzz",
    "0 1s|1|-1",
    "zzzz||",
    "0  1s|1|1s",
  ])('refuses the line "%s"', (line) => {
    const broken = readZoneData({ ...good, zones: { A: line } });
    expect(() => findZone(broken, "A")).toThrow(RangeError);
  });
});
