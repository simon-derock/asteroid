import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { parseCondition } from "./parse.ts";
import { anyCondition } from "./testing/arbitrary.ts";

const problems = (data: unknown): string[] => {
  const parsed = parseCondition(data);
  return parsed.ok ? [] : parsed.problems.map(({ path, message }) => `${path}: ${message}`);
};

describe("RULE-001 rules are data", () => {
  it("reads every kind of condition back from JSON unchanged", async () => {
    await fc.assert(
      fc.property(anyCondition, (condition) => {
        const parsed = parseCondition(JSON.parse(JSON.stringify(condition)));
        expect(parsed).toEqual({ ok: true, value: condition });
      }),
      { numRuns: 1000 },
    );
  });

  it("never throws, whatever it is given", async () => {
    const kind = fc.constantFrom("all", "not", "atLeast", "inSign", "aspects", "panchangam");
    const shaped = fc.record({
      kind,
      of: fc.anything(),
      count: fc.anything(),
      body: fc.anything(),
      from: fc.anything(),
      to: fc.anything(),
      by: fc.anything(),
      limb: fc.anything(),
      oneOf: fc.anything(),
    });
    await fc.assert(
      fc.property(fc.oneof(fc.anything(), shaped), (data) => {
        const parsed = parseCondition(data);
        if (!parsed.ok) expect(parsed.problems.length).toBeGreaterThan(0);
      }),
      { numRuns: 1000 },
    );
  });
});

describe("a problem names its place and what was expected", () => {
  it("reports every problem in one pass", () => {
    const found = problems({
      kind: "all",
      of: [
        { kind: "inSign", body: "jupitre", chart: "D7", signs: [0, 13, 1.5, "4"] },
        { kind: "inHouse", body: "moon", from: "moon", houses: [1] },
        { kind: "inHuose" },
      ],
    });
    expect(found).toEqual([
      expect.stringMatching(/^of\[0\]\.body: expected one of lagnam, sun, .*, got "jupitre"$/),
      'of[0].chart: expected one of D1, D9, D10, got "D7"',
      "of[0].signs[0]: expected a whole number from 1 to 12, got 0",
      "of[0].signs[1]: expected a whole number from 1 to 12, got 13",
      "of[0].signs[2]: expected a whole number from 1 to 12, got 1.5",
      'of[0].signs[3]: expected a whole number from 1 to 12, got "4"',
      "of[1].from: moon is always in house 1 from itself",
      expect.stringMatching(/^of\[2\]\.kind: expected one of all, .*, got "inHuose"$/),
    ]);
  });

  it.each([
    ["missing key", { kind: "clearOfSun" }, "body: missing"],
    [
      "misspelt key",
      { kind: "clearOfSun", body: "mars", degree: 9 },
      "degree: unknown key; expected kind, body",
    ],
    ["empty list", { kind: "any", of: [] }, "of: expected at least 1 item(s)"],
    [
      "repeated value",
      { kind: "inHouse", body: "sun", from: "moon", houses: [4, 4] },
      "houses[1]: 4 is listed twice",
    ],
    [
      "count above the number of parts",
      { kind: "atLeast", count: 2, of: [{ kind: "clearOfSun", body: "mars" }] },
      "count: expected a whole number from 1 to 1, got 2",
    ],
    [
      "one body together",
      { kind: "together", bodies: ["sun"] },
      "bodies: expected at least 2 item(s)",
    ],
    [
      "Rahu with Ketu",
      { kind: "together", bodies: ["rahu", "sun", "ketu"] },
      "bodies: rahu and ketu are always opposite, never together",
    ],
    [
      "an aspect the planet does not have",
      { kind: "aspects", from: "saturn", to: "moon", by: [7, 5] },
      "by[1]: saturn has no aspect on house 5",
    ],
    [
      "an aspect on itself",
      { kind: "aspects", from: "mars", to: "mars" },
      "to: mars does not aspect itself",
    ],
    [
      "a node ruling a house",
      { kind: "ownsHouse", body: "rahu", houses: [1] },
      "body: rahu rules no sign",
    ],
    [
      "a node with dignity",
      { kind: "dignity", body: "ketu", oneOf: ["own"] },
      "body: ketu has no agreed dignity",
    ],
    [
      "the Sun clear of itself",
      { kind: "clearOfSun", body: "sun" },
      "body: sun has no limit from the Sun",
    ],
    [
      "tithi 31",
      { kind: "panchangam", limb: "tithi", oneOf: [31] },
      "oneOf[0]: expected a whole number from 1 to 30, got 31",
    ],
    [
      "a house of 13 for a lord",
      { kind: "clearOfSun", body: { lordOf: 13 } },
      "body.lordOf: expected a whole number from 1 to 12, got 13",
    ],
    [
      "a lord given as text",
      { kind: "clearOfSun", body: { lordOf: "9" } },
      'body.lordOf: expected a whole number from 1 to 12, got "9"',
    ],
    [
      "one lord twice",
      { kind: "together", bodies: [{ lordOf: 9 }, { lordOf: 9 }] },
      "bodies: one lord is named twice",
    ],
    [
      "a lord that aspects itself",
      { kind: "aspects", from: { lordOf: 2 }, to: { lordOf: 2 } },
      "to: a lord does not aspect itself",
    ],
    [
      "an aspect that no planet has",
      { kind: "aspects", from: { lordOf: 2 }, to: 1, by: [2] },
      "by[0]: no planet has an aspect on house 2",
    ],
    [
      "nakshatra 28 in a star count",
      { kind: "starCount", oneOf: [28] },
      "oneOf[0]: expected a whole number from 1 to 27, got 28",
    ],
    [
      "a ninth part of the day",
      { kind: "dayPart", oneOf: [9] },
      "oneOf[0]: expected a whole number from 1 to 8, got 9",
    ],
    [
      "day 33 of a Tamil month",
      { kind: "tamilDate", month: 1, days: [33] },
      "days[0]: expected a whole number from 1 to 32, got 33",
    ],
    ["not an object", null, ": expected a condition, got null"],
  ])("refuses %s", (_, data, message) => {
    expect(problems(data)).toEqual([message]);
  });

  it("VARGA-002 searches only D1, D9 and D10", () => {
    const inChart = (chart: string) =>
      parseCondition({ kind: "inSign", body: "moon", chart, signs: [4] }).ok;
    const all = Array.from({ length: 60 }, (_, i) => `D${i + 1}`);
    expect(all.filter(inChart)).toEqual(["D1", "D9", "D10"]);
  });

  it("accepts the last value of each limb and refuses the next", () => {
    const last = { vaaram: 7, tithi: 30, nakshatra: 27, yoga: 27, karana: 60 };
    for (const [limb, value] of Object.entries(last)) {
      expect(problems({ kind: "panchangam", limb, oneOf: [value] })).toEqual([]);
      expect(problems({ kind: "panchangam", limb, oneOf: [value + 1] })).toHaveLength(1);
    }
  });

  it("stops at a depth of 16 and at 256 conditions", () => {
    const leaf = { kind: "clearOfSun", body: "mars" };
    const nested = (depth: number): unknown =>
      depth === 1 ? leaf : { kind: "not", of: nested(depth - 1) };
    expect(problems(nested(16))).toEqual([]);
    expect(problems(nested(17))).toEqual([expect.stringMatching(/: nested deeper than 16$/)]);
    const wide = (parts: number) => ({
      kind: "any",
      of: Array.from({ length: parts }, () => leaf),
    });
    expect(problems(wide(255))).toEqual([]);
    expect(problems(wide(256))).toEqual(["of[255]: more than 256 conditions"]);
    expect(problems(wide(5000))).toEqual(["of[255]: more than 256 conditions"]);
  });
});
