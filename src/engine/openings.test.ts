import { describe, expect, it } from "vitest";
import type { Board, SearchEvent, WindowView } from "../present/contract.ts";
import { createEngine } from "./index.ts";
import { CHENNAI, REAL_DATA } from "./testing/real-data.ts";
import { approved, INVENTED_RULE, RULE_FILES } from "./testing/rules.ts";

const LONG = { timeout: 120_000 };
const january: Board = {
  place: CHENNAI,
  from: "2027-01-01",
  to: "2027-01-31",
  placements: [],
  hours: { from: "09:00", to: "18:00" },
};
const sunInMagaram = { body: "sun", chart: "D1", sign: 10, wish: "must" } as const;

async function openings(rulebook: readonly unknown[], boards: readonly Board[], nakshatra = 4) {
  const engine = createEngine({ ...REAL_DATA, rulebook });
  await engine.setLanguage("en");
  const windows: WindowView[] = [];
  let last: SearchEvent | undefined;
  const { signal } = new AbortController();
  for await (const event of engine.openingTimes(boards, { nakshatra }, signal)) {
    if (event.kind === "window") windows.push(event.window);
    last = event;
  }
  if (last?.kind !== "finished") throw new Error("the search did not finish");
  return { windows, last };
}

/** Invented rules for an opening, each on its first day of use. */
const opening = (id: string, effect: string, when: object) =>
  approved({
    ...INVENTED_RULE,
    id: `opening.${id}`,
    name: { ta: `சோதனை ${id}`, en: `Test ${id}` },
    variant: id,
    effect,
    when,
  });
const THURSDAY = { kind: "panchangam", limb: "vaaram", oneOf: [5] };
const FRIDAY = { kind: "panchangam", limb: "vaaram", oneOf: [6] };
const OWN_STAR = { kind: "starCount", oneOf: [1] };

describe("RULE-005 MUH-001 while no opening rule is approved", () => {
  const drafts = RULE_FILES.map((rule) => ({ ...rule, status: "draft" }));

  it("finds nothing by itself and says why, in neutral words", async () => {
    const { windows, last } = await openings(drafts, [january]);
    expect(windows).toEqual([]);
    expect(last).toEqual({
      kind: "finished",
      total: 0,
      suggestions: [],
      facts: [
        {
          id: "noOpeningRule",
          text: "No astrologer has approved a rule for openings yet, so none is used here.",
        },
      ],
    });
  });

  it("still finds what the user placed, without any claim about it", async () => {
    const { windows, last } = await openings(drafts, [
      { ...january, placements: [sunInMagaram] },
      january,
    ]);
    // The Sun enters on the evening of the 14th, after the shop closes (SPEC.md section 20).
    expect(windows).toHaveLength(17);
    expect(windows[0]).toMatchObject({ date: "2027-01-15", start: "9:00 am", highlights: [] });
    expect(last).toMatchObject({ total: 17, facts: [{ id: "noOpeningRule" }] });
  });

  it("does not take an approved yoga for an opening rule", async () => {
    const { windows, last } = await openings([approved(INVENTED_RULE)], [january]);
    expect(windows).toEqual([]);
    expect(last).toMatchObject({ facts: [{ id: "noOpeningRule" }] });
  });
});

describe("MUH-001 with approved rules", () => {
  it("MUH-002 finds the times a rule supports and explains them", async () => {
    const { windows, last } = await openings([opening("a", "supports", THURSDAY)], [january]);
    expect(windows.map(({ date }) => date)).toEqual([
      "2027-01-07",
      "2027-01-14",
      "2027-01-21",
      "2027-01-28",
    ]);
    for (const window of windows) {
      expect(window).toMatchObject({ start: "9:00 am", end: "6:00 pm" });
      expect(window.highlights).toHaveLength(1);
      expect(window.highlights[0]?.reason).toBe("The day is Thursday. This is a test.");
    }
    expect(last).toEqual({ kind: "finished", total: 4, suggestions: [] });
  });

  it("SOLVE-007 lists the times first on which more rules agree, then the earlier ones", async () => {
    const rules = [
      opening("a", "supports", { kind: "any", of: [THURSDAY, FRIDAY] }),
      opening("b", "supports", FRIDAY),
    ];
    const { windows } = await openings(rules, [january]);
    const weekdays = windows.map(({ day }) => day.split(",")[0]);
    expect(weekdays).toEqual([...Array(5).fill("Friday"), ...Array(4).fill("Thursday")]);
  });

  it("POS-001 lets a weakening rule move a time down, and never names it", async () => {
    const rules = [
      opening("a", "supports", { kind: "any", of: [THURSDAY, FRIDAY] }),
      opening("against", "weakens", FRIDAY),
    ];
    const { windows, last } = await openings(rules, [january]);
    const weekdays = windows.map(({ day }) => day.split(",")[0]);
    expect(weekdays).toEqual([...Array(4).fill("Thursday"), ...Array(5).fill("Friday")]);
    expect(JSON.stringify([windows, last])).not.toContain("against");
  });

  it("counts from the nakshatra of the owner", async () => {
    const rules = [opening("star", "supports", OWN_STAR)];
    const { windows } = await openings(
      rules,
      [{ ...january, hours: { from: "00:00", to: "00:00" } }],
      8,
    );
    expect(windows.length).toBeGreaterThan(0);
    const engine = createEngine(REAL_DATA);
    await engine.setLanguage("en");
    for (const { startUtc, highlights } of windows) {
      const at = new Date(startUtc + 60_000).toISOString();
      const chart = await engine.chart({
        place: { ...CHENNAI, zone: "Etc/UTC" },
        when: { date: at.slice(0, 10), time: at.slice(11, 19) },
      });
      if (chart.kind !== "chart") throw new Error("a question instead of a chart");
      expect(chart.day.nakshatra[0]?.name).toBe("Poosam");
      expect(highlights[0]?.reason).toContain("the owner's own nakshatra");
    }
    await expect(openings(rules, [january], 28)).rejects.toThrow("not a nakshatra");
  });

  it("explains every window when the whole rulebook is approved", LONG, async () => {
    const { windows, last } = await openings(RULE_FILES.map(approved), [january]);
    expect(windows.length).toBeGreaterThan(0);
    expect(last).not.toHaveProperty("facts");
    const effects = new Map(RULE_FILES.map(({ id, effect }) => [id, effect]));
    for (const { highlights } of windows) {
      expect(highlights.length).toBeGreaterThan(0);
      for (const { id } of highlights) {
        expect(id).toMatch(/^opening\./);
        expect(effects.get(id)).toBe("supports");
      }
    }
    // More reasons come first, apart from the weakening rules that move a time down.
    const counts = windows.map(({ highlights }) => highlights.length);
    expect(counts[0]).toBeGreaterThan(counts.at(-1) ?? 0);
  });
});
