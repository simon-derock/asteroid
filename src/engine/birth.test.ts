import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { BirthInput, ChartView, Engine, PlaceChoice } from "../present/contract.ts";
import { createEngine } from "./index.ts";
import { CHENNAI, LONDON, LONGYEARBYEN, REAL_DATA } from "./testing/real-data.ts";

const engine = createEngine(REAL_DATA);
await engine.setLanguage("en");

const birthAt = (when: string, place: PlaceChoice = CHENNAI, timeChoice?: string): BirthInput => {
  const [date = "", time = ""] = when.split("T");
  return { place, when: { date, time }, ...(timeChoice === undefined ? {} : { timeChoice }) };
};

async function chartOf(birth: BirthInput, by: Pick<Engine, "chart"> = engine): Promise<ChartView> {
  const view = await by.chart(birth);
  if (view.kind !== "chart") throw new Error("a question instead of a chart");
  return view;
}

describe("the chart of a birth", () => {
  it("TIME-005 gives the example of the spec beside it", async () => {
    const { day } = await chartOf(birthAt("2026-12-24T05:00"));
    expect(day).toMatchObject({ tamilWeekday: "Wednesday", tamilDate: "Margazhi 8" });
    expect(day.daysDiffer).toBe(true);
  });

  it("PAN-007 has the limbs of the moment, one of each", async () => {
    const at = Date.parse("2026-12-24T12:00:00+05:30");
    const { day } = await chartOf(birthAt("2026-12-24T12:00"));
    for (const limb of ["tithi", "nakshatra", "yoga", "karana"] as const) {
      expect(day[limb]).toHaveLength(1);
      expect(day[limb][0]?.startUtc).toBeLessThanOrEqual(at);
      expect(day[limb][0]?.endUtc).toBeGreaterThan(at);
    }
  });

  it("TIME-006 names both Tamil days close to sunrise", async () => {
    const facts = async (when: string) =>
      (await chartOf(birthAt(when))).day.facts.map(({ id }) => id);
    expect(await facts("2026-12-24T06:27")).toEqual(["nearSunrise"]);
    expect(await facts("2026-12-24T06:40")).toEqual([]);
  });

  it("VARGA-001 CHART-003 fills all 16 charts", async () => {
    const { charts } = await chartOf(birthAt("2026-12-24T12:00"));
    expect(Object.keys(charts)).toHaveLength(16);
    for (const pieces of Object.values(charts)) expect(pieces).toHaveLength(10);
    expect(charts.D1.find(({ body }) => body === "moon")).toMatchObject({
      sign: 3,
      nakshatra: "Thiruvathirai, pada 2",
    });
  });

  it("CHART-004 says how long the Lagnam and the Moon keep their signs", async () => {
    const { holds } = await chartOf(birthAt("2026-12-24T12:00"));
    expect(holds.map(({ id }) => id)).toEqual([
      "holds.D1.lagnam",
      "holds.D9.lagnam",
      "holds.D10.lagnam",
      "holds.D1.moon",
    ]);
  });

  it("CHART-005 marks the periods that run now, not at birth", async () => {
    const { dasa } = await chartOf(birthAt("1990-05-01T10:00"));
    const [running, ...others] = dasa.filter(({ current }) => current);
    expect(others).toEqual([]);
    expect(Number(running?.start.slice(-4))).toBeLessThanOrEqual(2026);
    expect(Number(running?.end.slice(-4))).toBeGreaterThanOrEqual(2026);
  });

  it("CHART-005 gives dates beyond both ends of the data", async () => {
    for (const when of ["1900-01-01T00:00", "2099-12-31T23:59"]) {
      const { dasa } = await chartOf(birthAt(when));
      expect(dasa).toHaveLength(9);
    }
  });

  it("CHART-001 leaves the Lagnam out near the poles and says so", async () => {
    const view = await chartOf(birthAt("2026-12-24T12:00", LONGYEARBYEN));
    expect(view.charts.D1.map(({ body }) => body)).not.toContain("lagnam");
    expect(view.facts.map(({ id }) => id)).toContain("noLagnam");
    expect(view.holds.map(({ id }) => id)).toEqual(["holds.D1.moon"]);
  });

  it.each(["2026-12-24T24:00", "2026-12-24T5:00", "2026-13-01T05:00", "2026-12-24T"])(
    "refuses %s",
    async (when) => {
      await expect(engine.chart(birthAt(when))).rejects.toThrow(RangeError);
    },
  );
});

describe("TIME-002 a time that a clock change repeated or skipped", () => {
  // In 2026 British clocks go forward on 29 March at 01:00 and back on 25 October at 02:00.
  const inUtc: PlaceChoice = { ...LONDON, zone: "Etc/UTC" };

  it.each([
    ["2026-10-25T01:30", "first", "2026-10-25T00:30"],
    ["2026-10-25T01:30", "second", "2026-10-25T01:30"],
    ["2026-03-29T01:30", "withOldOffset", "2026-03-29T01:30"],
    ["2026-03-29T01:30", "withNewOffset", "2026-03-29T00:30"],
  ])("asks about %s, and '%s' means %s UTC", async (when, id, utc) => {
    const question = await engine.chart(birthAt(when, LONDON));
    if (question.kind !== "timeQuestion") throw new Error("no question");
    expect(question.text).toContain("1:30 am");
    expect(question.choices.map((choice) => choice.id)).toContain(id);
    const answered = await chartOf(birthAt(when, LONDON, id));
    expect(answered.charts).toEqual((await chartOf(birthAt(utc, inUtc))).charts);
  });

  it("asks again when the answer belongs to another question", async () => {
    const birth = birthAt("2026-10-25T01:30", LONDON, "withOldOffset");
    expect((await engine.chart(birth)).kind).toBe("timeQuestion");
  });

  it("ignores an old answer when the time is clear", async () => {
    const clear = birthAt("2026-12-24T12:00");
    expect(await engine.chart({ ...clear, timeChoice: "first" })).toEqual(
      await engine.chart(clear),
    );
  });
});

describe("the data behind it", () => {
  it("EPH-006 no method answers when the planet data was changed", async () => {
    const bytes = REAL_DATA.ephemeris.bytes.slice();
    bytes[1000] = (bytes[1000] ?? 0) ^ 1;
    const broken = createEngine({ ...REAL_DATA, ephemeris: { ...REAL_DATA.ephemeris, bytes } });
    await expect(broken.day(CHENNAI, "2026-12-24")).rejects.toThrow("planet data");
    await expect(broken.chart(birthAt("2026-12-24T12:00"))).rejects.toThrow("planet data");
  });

  it("RULE-003 a rule file with a mistake is not passed over in silence", async () => {
    const broken = createEngine({ ...REAL_DATA, rulebook: [{ id: "yoga.empty" }] });
    await expect(broken.day(CHENNAI, "2026-12-24")).rejects.toThrow("rulebook");
  });

  it("gives the same chart on every run, for any birth", async () => {
    const again = createEngine(REAL_DATA);
    await again.setLanguage("en");
    const anyMinute = fc
      .integer({ min: Date.UTC(1900, 0, 1) / 60_000, max: Date.UTC(2099, 11, 31) / 60_000 })
      .map((minutes) => new Date(minutes * 60_000).toISOString().slice(0, 16));
    await fc.assert(
      fc.asyncProperty(anyMinute, async (when) => {
        const birth = birthAt(when);
        const one = await engine.chart(birth);
        expect(await again.chart(birth)).toEqual(one);
      }),
      { numRuns: 60 },
    );
  });
});
