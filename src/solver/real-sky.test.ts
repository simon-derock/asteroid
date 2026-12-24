import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { loadSky, type Sky } from "../ephemeris/index.ts";
import { type Condition, evaluate, momentAt } from "../rules/index.ts";
import { anyCondition } from "../rules/testing/arbitrary.ts";
import type { Sign } from "../units/angle.ts";
import { interval, type UtcMs, utcMs } from "../units/instant.ts";
import { place } from "../units/place.ts";
import { covers, type Here, openIndex, sourcesAt, windowsOf, windowsWhere } from "./index.ts";
import { LONG, SEED } from "./testing/boards.ts";

const DAY = 86_400_000;
const INDIA = 19_800_000;
const chennai: Here = { place: place(13.0827, 80.2707), clock: () => INDIA };

const sky = await realSky();
const index = openIndex(sky);

async function realSky(): Promise<Sky> {
  const folder = "data/ephemeris";
  const manifest = JSON.parse(readFileSync(`${folder}/manifest.json`, "utf8"));
  const bytes = new Uint8Array(readFileSync(`${folder}/${manifest.file}`));
  const result = await loadSky(manifest, bytes, async (data) =>
    createHash("sha256").update(data).digest("hex"),
  );
  if (!result.ok) throw new Error(result.message);
  return result.sky;
}

const inIndia = (text: string): UtcMs => utcMs(Date.parse(`${text}+05:30`));
const windows = (condition: Condition, from: string, to: string, here: Here = chennai) =>
  windowsWhere(
    condition,
    windowsOf([interval(inIndia(from), inIndia(to))]),
    sourcesAt(index, here),
  );

describe("BUD-002 window edges against the reference values of SPEC.md section 20", () => {
  // Those are printed in whole seconds, so half a second more is allowed.
  const near = (found: number | undefined, expected: string): void => {
    expect(Math.abs((found ?? 0) - inIndia(expected))).toBeLessThanOrEqual(1500);
  };

  it.each([
    ["2026-01-01T00:00:00", "2026-01-14T15:07:17"],
    ["2027-01-01T00:00:00", "2027-01-14T21:10:22"],
  ])("SOLVE-004 the Sun enters Magaram, searched from %s", (from, expected) => {
    const magaram: Condition = { kind: "inSign", body: "sun", chart: "D1", signs: [10 as Sign] };
    near(windows(magaram, from, expected.replace(/-14T.*/, "-31T00:00:00"))[0]?.start, expected);
  });

  it("Pournami and Thiruvathirai end, and the weekday changes at sunrise", () => {
    const from = "2026-12-24T00:00:00";
    const to = "2026-12-26T00:00:00";
    const limb = (name: "tithi" | "nakshatra" | "vaaram", value: number): Condition => ({
      kind: "panchangam",
      limb: name,
      oneOf: [value],
    });
    near(windows(limb("tithi", 15), from, to)[0]?.end, "2026-12-24T06:58:14");
    near(windows(limb("nakshatra", 6), from, to)[0]?.end, "2026-12-25T01:47:17");
    // Wednesday is 4 and lasts until the Sun rises on Thursday.
    near(windows(limb("vaaram", 4), from, to)[0]?.end, "2026-12-24T06:27:36");
  });
});

it("RULE-007 SOLVE-002 chart and search agree under the real sky of Chennai", LONG, async () => {
  const sources = sourcesAt(index, chennai);
  const anyRange = fc.record({
    first: fc.integer({ min: 0, max: 72_900 }),
    days: fc.integer({ min: 1, max: 30 }),
  });
  const anyShares = fc.array(fc.nat({ max: 999 }), { minLength: 10, maxLength: 10 });
  await fc.assert(
    fc.property(anyCondition, anyRange, anyShares, (condition, { first, days }, shares) => {
      const start = Date.UTC(1900, 0, 1) + first * DAY;
      const range = interval(utcMs(start), utcMs(start + days * DAY));
      const holds = (at: number): boolean =>
        evaluate(condition, momentAt(sources, at as UtcMs)).holds;
      const found = windowsWhere(condition, windowsOf([range]), sources);
      for (const { start, end } of found.slice(0, 10)) {
        expect([holds(start), holds(end - 1)]).toEqual([true, true]);
        if (start > range.start) expect(holds(start - 1)).toBe(false);
        if (end < range.end) expect(holds(end)).toBe(false);
      }
      for (const share of shares) {
        const at = utcMs(start + share * days * (DAY / 1000));
        expect(covers(found, at)).toBe(holds(at));
      }
    }),
    { numRuns: Number(process.env.BOARDS ?? 400), seed: SEED, endOnFailure: true },
  );
});

describe("places with a gap in the answers", () => {
  const always: Condition = { kind: "panchangam", limb: "vaaram", oneOf: [1, 2, 3, 4, 5, 6, 7] };

  it("has no weekday where the Sun stays down, and one again after it", () => {
    const north: Here = { place: place(78, 15), clock: () => 3_600_000 };
    const found = windows(always, "2026-01-05T00:00:00", "2026-03-20T00:00:00", north);
    expect(found).toHaveLength(1);
    // At 78 degrees north the Sun first rises again in the middle of February.
    expect(new Date(found[0]?.start ?? 0).toISOString().slice(0, 7)).toBe("2026-02");
    expect(sourcesAt(index, north).lagnamAt).toBeUndefined();
  });

  it("asks for a place before it names a weekday", () => {
    const { limbAt } = sourcesAt(index);
    expect(() => limbAt("vaaram", utcMs(0))).toThrow("needs a place");
    expect(limbAt("tithi", utcMs(0))).toBeGreaterThan(0);
  });
});
