import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { BirthInput, ChartView, Language } from "../present/contract.ts";
import { textProblems } from "../present/index.ts";
import { type Connected, createEngine } from "./engine.ts";
import { PLACES, REAL_DATA } from "./testing/real-data.ts";
import { approved, INVENTED_RULE, RULE_FILES } from "./testing/rules.ts";
import { textsIn } from "./testing/texts.ts";

// What the product promises about everything that leaves the engine, tried on random births.

const LANGUAGES: readonly Language[] = ["ta", "en"];

const anyDate = fc
  .integer({ min: Date.UTC(1900, 0, 2) / 60_000, max: Date.UTC(2099, 11, 31) / 60_000 })
  .map((minutes) => new Date(minutes * 60_000).toISOString());
const anyBirth: fc.Arbitrary<BirthInput> = fc
  .tuple(fc.constantFrom(...PLACES), anyDate)
  .map(([place, iso]) => ({
    place,
    when: { date: iso.slice(0, 10), time: iso.slice(11, 16) },
  }));

const withRules = (rulebook: readonly unknown[]) => createEngine({ ...REAL_DATA, rulebook });

async function chartOf(engine: Connected, birth: BirthInput): Promise<ChartView> {
  let view = await engine.chart(birth);
  if (view.kind === "timeQuestion") {
    const timeChoice = view.choices[0]?.id ?? "";
    view = await engine.chart({ ...birth, timeChoice });
  }
  if (view.kind !== "chart") throw new Error("asked twice");
  return view;
}

describe("RULE-005 a draft never reaches a user", () => {
  it("no chart has a highlight while every rule is a draft", async () => {
    const drafts = RULE_FILES.map((rule) => ({ ...rule, status: "draft" }));
    const engine = withRules(drafts);
    await fc.assert(
      fc.asyncProperty(anyBirth, async (birth) => {
        expect((await chartOf(engine, birth)).highlights).toEqual([]);
      }),
      { numRuns: 50 },
    );
  });

  it("a rule appears as soon as its status changes, exactly where it holds", async () => {
    const before = withRules([INVENTED_RULE]);
    const after = withRules([approved(INVENTED_RULE)]);
    await after.setLanguage("en");
    let seen = 0;
    await fc.assert(
      fc.asyncProperty(anyBirth, async (birth) => {
        expect((await chartOf(before, birth)).highlights).toEqual([]);
        const { charts, highlights } = await chartOf(after, birth);
        const signOf = (body: string) =>
          charts.D1.find((piece) => piece.body === body)?.sign ?? Number.NaN;
        const holds = (signOf("jupiter") - signOf("moon") + 12) % 3 === 0;
        expect(highlights.map(({ id }) => id)).toEqual(holds ? ["yoga.invented.a"] : []);
        if (!holds) return;
        seen++;
        expect(highlights[0]?.reason).toMatch(/^Jupiter is .* the Moon\. This is a test\.$/);
      }),
      { numRuns: 100 },
    );
    expect(seen).toBeGreaterThan(10);
  });
});

describe("POS-001 POS-003 with every rule of the rulebook approved", () => {
  const engine = withRules(RULE_FILES.map(approved));
  const effects = new Map(RULE_FILES.map(({ id, effect }) => [id, effect]));

  it("only rules that support reach the chart, and some do", async () => {
    let seen = 0;
    await fc.assert(
      fc.asyncProperty(anyBirth, async (birth) => {
        for (const { id } of (await chartOf(engine, birth)).highlights) {
          expect(effects.get(id)).toBe("supports");
          seen++;
        }
      }),
      { numRuns: 100 },
    );
    expect(seen).toBeGreaterThan(50);
  });
});

describe("L10N-001 POS-007 every text of every method", () => {
  const engine = withRules(RULE_FILES.map(approved));

  /** Every answer of the engine about one birth. */
  const answersIn = async (language: Language, birth: BirthInput) => {
    await engine.setLanguage(language);
    return {
      chart: await chartOf(engine, birth),
      day: await engine.day(birth.place, birth.when.date),
    };
  };

  it("is in one language and free of negative and guaranteeing words", async () => {
    await fc.assert(
      fc.asyncProperty(anyBirth, async (birth) => {
        for (const language of LANGUAGES) {
          for (const { path, text } of textsIn(await answersIn(language, birth))) {
            expect(textProblems(text, language), `${path}: ${text}`).toEqual([]);
          }
        }
      }),
      { numRuns: 25 },
    );
  });

  it("changes when the language is switched", async () => {
    await fc.assert(
      fc.asyncProperty(anyBirth, async (birth) => {
        const [tamil, english] = [
          textsIn(await answersIn("ta", birth)),
          textsIn(await answersIn("en", birth)),
        ];
        expect(tamil.map(({ path }) => path)).toEqual(english.map(({ path }) => path));
        for (const [i, { path, text }] of tamil.entries()) {
          // Degrees such as 14°42′ and empty fields are the same for every reader.
          if (/\p{L}/u.test(text)) expect(text, path).not.toBe(english[i]?.text);
        }
      }),
      { numRuns: 25 },
    );
  });

  it("answers in the language that was set when it was asked", async () => {
    await engine.setLanguage("en");
    const asked = engine.day(PLACES[0] as (typeof PLACES)[number], "2026-12-24");
    await engine.setLanguage("ta");
    expect((await asked).calendarWeekday).toBe("Thursday");
  });
});
