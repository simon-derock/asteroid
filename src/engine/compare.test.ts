import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { Board, Slot } from "../present/contract.ts";
import { termsIn } from "../present/terms.ts";
import { createEngine } from "./index.ts";
import { anySample, clockAt, signsAt } from "./testing/boards.ts";
import { CHENNAI, LONDON, LONGYEARBYEN, NEW_YORK, REAL_DATA } from "./testing/real-data.ts";
import { approved, INVENTED_RULE, RULE_FILES } from "./testing/rules.ts";

const MINUTE = 60_000;
const board: Board = { place: CHENNAI, from: "2026-12-01", to: "2026-12-31", placements: [] };
const morning: Slot = { date: "2026-12-24", from: "04:00", to: "09:00" };

async function english(rulebook: readonly unknown[] = REAL_DATA.rulebook) {
  const engine = createEngine({ ...REAL_DATA, rulebook });
  await engine.setLanguage("en");
  return engine;
}
const engine = await english();

const thursday = { kind: "panchangam", limb: "vaaram", oneOf: [5] };
const rule = (id: string, effect: string, when: object) =>
  approved({ ...INVENTED_RULE, id, variant: id, effect, when });

describe("MUH-003 fixed times side by side", () => {
  it("shows the Tamil day, tithi and nakshatra with the part of the slot they last", async () => {
    const { slots } = await engine.compare([morning], board);
    // SPEC.md section 20: sunrise 06:27:36 and Pournami ends 06:58:14. The nakshatra changes at
    // 04:53, as in tests/golden/limbs-2026.json.
    expect(slots[0]).toMatchObject({
      day: "Thursday, 24 December 2026",
      date: "2026-12-24",
      start: "4:00 am",
      end: "9:00 am",
      length: "5 hours",
      tamilDays: [
        { name: "Wednesday, Margazhi 8", span: "until 6:27 am" },
        { name: "Thursday, Margazhi 9", span: "from 6:27 am" },
      ],
      tithi: [{ name: "Pournami", span: "until 6:58 am" }, { span: "from 6:58 am" }],
      nakshatra: [
        { name: "Mirugaseeridam", span: "until 4:53 am" },
        { name: "Thiruvathirai", span: "from 4:53 am" },
      ],
      pieces: [],
      highlights: [],
      facts: [],
    });
  });

  it("keeps the order in which the slots were typed, also when two are the same", async () => {
    const later = { ...morning, date: "2026-12-26" };
    const { slots } = await engine.compare([later, morning, later], board);
    expect(slots.map(({ date }) => date)).toEqual(["2026-12-26", "2026-12-24", "2026-12-26"]);
  });

  it("ends on the next day when the end is earlier than the start", async () => {
    const night = { date: "2026-12-24", from: "22:00", to: "02:00" };
    const { slots } = await engine.compare([night], board);
    expect(slots[0]).toMatchObject({ end: "25 December, 2:00 am", length: "4 hours" });
    // Thiruvathirai ends at 01:47:17, after midnight.
    expect(slots[0]?.nakshatra[0]?.span).toBe("until 25 December, 1:47 am");
  });

  it("names the Lagnam and the pieces exactly where chartAt has them", async () => {
    const signs = termsIn("en").signs.map(({ name }) => name);
    const anyStart = fc.integer({ min: 0, max: 23 * 60 });
    await fc.assert(
      fc.asyncProperty(
        anySample({ days: 1, pieces: 4 }),
        anyStart,
        fc.integer({ min: 30, max: 300 }),
        async ({ board: one }, start, length) => {
          const clock = (minutes: number) =>
            `${String(Math.floor(minutes / 60) % 24).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
          const slot = { date: one.from, from: clock(start), to: clock(start + length) };
          const { slots } = await engine.compare([slot], one);
          const [view] = slots;
          if (!view) throw new Error("no slot");
          // Find the start in UTC with the zone rules of Node, not with ours.
          const guess = Date.parse(`${slot.date}T${slot.from}:00Z`);
          const at = [...Array(105).keys()]
            .map((quarter) => guess + (quarter - 56) * 15 * MINUTE)
            .find((utc) => {
              const seen = clockAt(utc, one.place.zone);
              return seen.date === slot.date && seen.time.startsWith(slot.from);
            });
          fc.pre(at !== undefined && view.facts.every(({ id }) => id !== "clocksMove"));
          const instants = Array.from({ length }, (_, minute) => (at ?? 0) + minute * MINUTE);
          const seen = instants.map((utc) => signsAt(one.place, utc));
          const rising = seen.map((signOf) => signs[signOf({ body: "lagnam", chart: "D1" }) - 1]);
          const changes = rising.filter((name, i) => name !== rising[i - 1]);
          const named = view.lagnam.map(({ name }) => name);
          // One minute apart, a stay shorter than that can only be missing in the slow list.
          expect(named).toEqual(expect.arrayContaining(changes));
          expect(named.length - changes.length).toBeLessThanOrEqual(2);
          for (const piece of one.placements) {
            const stands = seen.some((signOf) => signOf(piece) === piece.sign);
            const always = seen.every((signOf) => signOf(piece) === piece.sign);
            const found = view.pieces.filter(({ name }) => {
              const body = termsIn("en").bodies[piece.body].name;
              const chart = piece.chart === "D1" ? "" : ` in ${piece.chart}`;
              return name === `${body} in ${signs[piece.sign - 1]}${chart}`;
            });
            if (stands) expect(found.length).toBeGreaterThan(0);
            if (found[0]?.span === "all the time") expect(always).toBe(true);
          }
        },
      ),
      { numRuns: 60 },
    );
  });

  it("leaves out a piece that is not there, without a word about it", async () => {
    const placements = [
      { body: "sun", chart: "D1", sign: 9, wish: "must" },
      { body: "saturn", chart: "D1", sign: 1, wish: "prefer" },
    ] as const;
    const { slots } = await engine.compare([morning], { ...board, placements });
    expect(slots[0]?.pieces).toEqual([{ name: "Sun in Dhanusu", span: "all the time" }]);
    expect(JSON.stringify(slots)).not.toContain("Saturn");
  });
});

describe("RULE-005 MUH-003 rules", () => {
  it("says once that no rule is approved, and names the kind that was asked for", async () => {
    const drafts = await english(RULE_FILES.map((one) => ({ ...one, status: "draft" })));
    const plain = await drafts.compare([morning, morning], board);
    expect(plain.facts.map(({ id }) => id)).toEqual(["noRule"]);
    const opening = await drafts.compare([morning, morning], board, { nakshatra: 4 });
    expect(opening.facts.map(({ id }) => id)).toEqual(["noOpeningRule"]);
    for (const { highlights } of [...plain.slots, ...opening.slots]) expect(highlights).toEqual([]);
  });

  it("shows an approved rule with the part of the slot in which it holds", async () => {
    const by = await english([rule("opening.a", "supports", thursday)]);
    const { slots, facts } = await by.compare([morning], board, {});
    expect(facts).toEqual([]);
    expect(slots[0]?.highlights).toMatchObject([
      { id: "opening.a", span: "from 6:27 am", reason: "The day is Thursday. This is a test." },
    ]);
    // For any other purpose, a rule about openings says nothing.
    expect((await by.compare([morning], board)).slots[0]?.highlights).toEqual([]);
  });

  it("POS-001 keeps a weakening rule inside, and changes no order for it", async () => {
    const by = await english([
      rule("opening.a", "supports", thursday),
      rule("opening.against", "weakens", thursday),
    ]);
    const friday = { ...morning, date: "2026-12-25", from: "12:00", to: "13:00" };
    const view = await by.compare([morning, friday], board, {});
    expect(JSON.stringify(view)).not.toContain("against");
    expect(view.slots.map(({ date }) => date)).toEqual(["2026-12-24", "2026-12-25"]);
  });

  it("uses the owner's nakshatra only when it is known", async () => {
    const by = await english([rule("opening.star", "supports", { kind: "starCount", oneOf: [1] })]);
    const ids = async (owner: { nakshatra?: number }) =>
      (await by.compare([morning], board, owner)).slots[0]?.highlights.map(({ id }) => id);
    expect(await ids({ nakshatra: 6 })).toEqual(["opening.star"]);
    expect(await ids({ nakshatra: 7 })).toEqual([]);
    expect(await ids({})).toEqual([]);
    await expect(by.compare([morning], board, { nakshatra: 0 })).rejects.toThrow(RangeError);
  });
});

describe("the limits of a slot", () => {
  it("TIME-002 says when clocks are moved, and how the time was taken", async () => {
    // British clocks go forward at 01:00 on 29 March 2026 and back at 02:00 on 25 October.
    const inLondon = { ...board, place: LONDON };
    const slots = [
      { date: "2026-03-29", from: "00:30", to: "03:00" },
      { date: "2026-03-29", from: "01:15", to: "01:45" },
      { date: "2026-10-25", from: "01:30", to: "03:00" },
      { date: "2026-03-28", from: "23:00", to: "01:30" },
    ];
    const { slots: views } = await engine.compare(slots, inLondon);
    expect(views.map(({ length }) => length)).toEqual([
      "1 hour 30 minutes",
      "30 minutes",
      "2 hours 30 minutes",
      "2 hours",
    ]);
    const said = views.map(({ facts }) => facts.some(({ id }) => id === "clocksMove"));
    expect(said).toEqual([false, true, true, true]);
    expect(views[1]?.start).toBe("2:00 am");
  });

  it("CHART-001 leaves the Lagnam out near the poles and says so", async () => {
    const north = { ...board, place: LONGYEARBYEN };
    const { slots } = await engine.compare([morning], north);
    expect(slots[0]).toMatchObject({ lagnam: [], tamilDays: [] });
    expect(slots[0]?.facts.map(({ id }) => id)).toEqual(["noLagnam", "noSunrise", "dateInChennai"]);
  });

  it("PAN-011 names the date in Chennai abroad, once for each slot", async () => {
    const abroad = await engine.compare(
      Array.from({ length: 5 }, (_, i) => ({
        ...morning,
        date: `2026-${String(i + 3).padStart(2, "0")}-25`,
      })),
      { ...board, place: NEW_YORK },
    );
    const ids = abroad.slots.map(({ facts }) => facts.map(({ id }) => id));
    expect(ids.flat()).toContain("dateInChennai");
    for (const one of ids) expect(new Set(one).size).toBe(one.length);
  });

  it.each([
    { ...morning, to: "04:00" },
    { ...morning, date: "2026-02-30" },
    { ...morning, from: "24:00" },
  ])("refuses $date, $from to $to", async (slot) => {
    await expect(engine.compare([slot], board)).rejects.toThrow(RangeError);
  });
});
