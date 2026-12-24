import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import type {
  BirthInput,
  Board,
  ChartView,
  Engine,
  Highlight,
  Language,
  Placement,
  SearchEvent,
  SignNumber,
  Slot,
} from "../present/contract.ts";
import { phrasesIn, textProblems } from "../present/index.ts";
import { createEngine } from "./index.ts";
import { anySample, BODIES, resultOf, type Sample } from "./testing/boards.ts";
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

const someBoard = anySample({ days: 60, pieces: 4 });
const someShare = fc.double({ min: 0, max: 1, noNaN: true });
const LONG = { timeout: 120_000 };

/** Said of a rule that holds all the time when none of its reasons does. */
const EVERY_CONDITION = phrasesIn("ta").everyConditionMet();

const withRules = (rulebook: readonly unknown[]) => createEngine({ ...REAL_DATA, rulebook });

async function chartOf(engine: Engine, birth: BirthInput): Promise<ChartView> {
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

describe("POS-003 what is said about a window", () => {
  const engine = withRules(RULE_FILES.map(approved));

  // In Tamil a semicolon separates the facts, so they can be compared one by one.
  const factsOf = ({ reason }: Highlight) =>
    (/^(.*?)\.(?:\s|$)/u.exec(reason)?.[1] ?? "").split("; ");

  it("is true all the way through it, with every reason given", LONG, async () => {
    await engine.setLanguage("ta");
    let seen = 0;
    // How many boards have a finding is up to chance, so it goes on until enough were seen.
    const enough = 60;
    const seed = Date.now();
    const samples = await fc.sample(fc.tuple(anySample({ days: 20, pieces: 4 }), someShare), {
      numRuns: 400,
      seed,
    });
    for (const [{ board }, share] of samples) {
      if (seen >= enough) break;
      const { windows } = await resultOf(engine, [board]);
      for (const { startUtc, endUtc, highlights } of windows.slice(0, 12)) {
        const at = new Date(Math.floor(startUtc + share * (endUtc - 1 - startUtc)));
        const birth: BirthInput = {
          place: { ...board.place, zone: "Etc/UTC" },
          when: { date: at.toISOString().slice(0, 10), time: at.toISOString().slice(11, 19) },
        };
        // A birth is typed in whole seconds, which can lie just before a very short window.
        if (Math.floor(at.getTime() / 1000) * 1000 < startUtc) continue;
        const there = (await chartOf(engine, birth)).highlights;
        for (const highlight of highlights) {
          const same = there.find(({ id }) => id === highlight.id);
          expect(same?.title, `seed ${seed}`).toBe(highlight.title);
          // At some moments there can be one more reason, but never one less.
          const facts = factsOf(highlight).filter((fact) => `${fact}.` !== EVERY_CONDITION);
          expect(same && factsOf(same)).toEqual(expect.arrayContaining(facts));
          seen++;
        }
      }
    }
    expect(seen).toBeGreaterThanOrEqual(enough);
  });
});

describe("L10N-001 POS-007 every text of every method", () => {
  const engine = withRules(RULE_FILES.map(approved));
  const drafts = withRules(RULE_FILES.map((rule) => ({ ...rule, status: "draft" })));

  const slotsOn = ({ from }: Board): readonly Slot[] => [
    { date: from, from: "04:00", to: "10:30" },
    { date: from, from: "20:00", to: "02:00" },
  ];

  const openingsOf = async (by: Engine, board: Board) => {
    const events: SearchEvent[] = [];
    const { signal } = new AbortController();
    for await (const event of by.openingTimes([board], { nakshatra: 4 }, signal)) {
      if (event.kind === "window") events.push(event);
      // The boards of suggestions hold no text of the engine.
      if (event.kind === "finished") events.push({ ...event, suggestions: [] });
    }
    return events;
  };

  /** Every answer of the engine about one birth, one board and one board without a match. */
  const answersIn = async (language: Language, birth: BirthInput, { board }: Sample) => {
    await engine.setLanguage(language);
    await drafts.setLanguage(language);
    const turned = board.placements.map(
      (piece): Placement => ({ ...piece, sign: ((piece.sign % 12) + 1) as SignNumber }),
    );
    const found = await resultOf(engine, [board]);
    return {
      chart: await chartOf(engine, birth),
      day: await engine.day(birth.place, birth.when.date),
      windows: found.windows.slice(0, 20),
      people: await engine.sharedWith(birth),
      born: await engine.sharedWith(board),
      compared: await engine.compare(slotsOn(board), board),
      opened: await drafts.compare(slotsOn(board), board, {}),
      openings: (await openingsOf(engine, board)).slice(0, 20),
      without: await openingsOf(drafts, board),
      suggestions: (await resultOf(engine, [{ ...board, placements: turned }])).suggestions.map(
        ({ text }) => ({ text }),
      ),
      squares: await Promise.all(BODIES.map((body) => engine.squares(board, body))),
    };
  };

  it("is in one language and free of negative and guaranteeing words", LONG, async () => {
    const clean = new Set<string>();
    await fc.assert(
      fc.asyncProperty(anyBirth, someBoard, async (birth, sample) => {
        for (const language of LANGUAGES) {
          for (const { path, text } of textsIn(await answersIn(language, birth, sample))) {
            if (clean.has(language + text)) continue;
            // A person's name is what it is, even if it looks like a listed word.
            const problems = textProblems(text, language).filter(
              ({ kind }) => kind === "script" || !path.endsWith(".person"),
            );
            expect(problems, `${path}: ${text}`).toEqual([]);
            clean.add(language + text);
          }
        }
      }),
      { numRuns: 6 },
    );
  });

  it("changes when the language is switched", LONG, async () => {
    await fc.assert(
      fc.asyncProperty(anyBirth, someBoard, async (birth, sample) => {
        const [tamil, english] = [
          textsIn(await answersIn("ta", birth, sample)),
          textsIn(await answersIn("en", birth, sample)),
        ];
        expect(tamil.map(({ path }) => path)).toEqual(english.map(({ path }) => path));
        for (const [i, { path, text }] of tamil.entries()) {
          // Degrees such as 14°42′ and empty fields are the same for every reader.
          if (/\p{L}/u.test(text)) expect(text, path).not.toBe(english[i]?.text);
        }
      }),
      { numRuns: 6 },
    );
  });

  it("answers in the language that was set when it was asked", async () => {
    await engine.setLanguage("en");
    const asked = engine.day(PLACES[0] as (typeof PLACES)[number], "2026-12-24");
    await engine.setLanguage("ta");
    expect((await asked).calendarWeekday).toBe("Thursday");
  });
});
