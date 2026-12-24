import { globSync, readFileSync } from "node:fs";
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { LONGEST_QUESTION } from "./ask.ts";
import type { FindPlaces } from "./places.ts";
import type { Asked, AskedBoards } from "./result.ts";
import { FRESH } from "./testing/fresh-questions.ts";
import { LATER_QUESTIONS } from "./testing/later-questions.ts";
import { QUESTIONS } from "./testing/questions.ts";
import { shareOneRange } from "./testing/reading.ts";
import { ask, CONTEXT, CURRENT } from "./testing/world.ts";
import { tokensOf } from "./text.ts";

const boardsOf = (text: string, answers: Readonly<Record<string, number>> = {}): AskedBoards => {
  const asked = ask(text, { ...CONTEXT, answers });
  if (asked.kind !== "boards") throw new Error(`${text}: ${asked.kind}`);
  return asked;
};
const unclearOf = (asked: Asked) =>
  "notUnderstood" in asked ? asked.notUnderstood.map(({ text }) => text) : [];

const EVERY_QUESTION = [...QUESTIONS, ...LATER_QUESTIONS, ...FRESH];

/** Any question from the table, so that properties meet every part of the grammar. */
const question = fc.constantFrom(...QUESTIONS.map(([text]) => text));
/** Words that no list has and no list is near to. */
const nonsense = fc
  .string({ unit: fc.constantFrom(..."xqzvwk"), minLength: 6, maxLength: 9 })
  .map((word) => `xq${word}`);
const anyText = fc.oneof(
  question,
  fc.string({ unit: "binary", maxLength: 80 }),
  fc
    .array(
      fc.oneof(
        question.map((text) => text.split(" ")[0] ?? ""),
        nonsense,
      ),
      { maxLength: 12 },
    )
    .map((words) => words.join(" ")),
  fc.tuple(question, question).map(([one, other]) => `${one.slice(0, 40)}${other.slice(-40)}`),
);

describe("what every answer keeps to", () => {
  it("ASK-004 returns a word it does not know exactly as typed, wherever it stands", async () => {
    await fc.assert(
      fc.property(question, nonsense, fc.boolean(), (text, word, first) => {
        const asked = ask(first ? `${word}, ${text}` : `${text}, ${word}`, CONTEXT);
        if ("notUnderstood" in asked) expect(unclearOf(asked)).toContain(word);
        else expect(["notAnswered", "doctorFirst", "tooLong"]).toContain(asked.kind);
      }),
    );
  });

  it("ASK-004 loses no word: each one is understood, asked about, left out or passed over", () => {
    for (const [text] of EVERY_QUESTION) {
      const asked = ask(text, CONTEXT);
      if (!("passedOver" in asked)) continue;
      const accounted = [
        ...asked.notUnderstood.map((one) => one.text),
        ...asked.questions.map((one) => one.text),
        ...("understood" in asked ? asked.understood : []).map((one) => one.text),
        ...asked.passedOver,
      ].join(" ");
      const words = tokensOf(text).filter(({ kind }) => kind !== "mark");
      // The ல் of 11ல்சுக்கிரன் is quoted with the number.
      const missing = words.filter(
        ({ text: word }) =>
          !accounted.includes(word) && !accounted.includes(word.replace(/^ல்/, "")),
      );
      expect([text, missing.map((one) => one.text)]).toEqual([text, []]);
      for (const { text: word } of words.filter((one) => !one.text.startsWith("ல்"))) {
        const times = (where: string) => where.split(word).length;
        expect([text, word, times(accounted) >= times(text)]).toEqual([text, word, true]);
      }
    }
  });

  it("ASK-004 never takes a word of the question for part of a town's name", () => {
    // Finds Madurai in any text that has it, as a generous search would.
    const generous: FindPlaces = (name) => {
      const found = ["மதுரை", "madurai"].filter((town) => name.toLowerCase().includes(town));
      return found.length > 0 ? CONTEXT.findPlaces("madurai") : CONTEXT.findPlaces(name);
    };
    for (const [text] of EVERY_QUESTION) {
      expect(ask(text, { ...CONTEXT, findPlaces: generous })).toEqual(ask(text, CONTEXT));
    }
  });

  it("ASK-001 gives boards that can be searched, whatever is typed", async () => {
    await fc.assert(
      fc.property(anyText, (text) => {
        const asked = ask(text, CONTEXT);
        if (asked.kind !== "boards") return;
        expect(shareOneRange(asked.boards)).toBe(true);
        for (const { placements, from, to, hours } of asked.boards) {
          expect(from <= to && from >= "1900-01-01" && to <= "2099-12-31").toBe(true);
          const squares = placements.map(({ body, chart }) => `${body} ${chart}`);
          expect(new Set(squares).size).toBe(squares.length);
          for (const { sign } of placements) expect(sign >= 1 && sign <= 12).toBe(true);
          if (hours)
            expect(`${hours.from} ${hours.to}`).toMatch(/^[0-2]\d:[0-5]\d [0-2]\d:[0-5]\d$/);
        }
      }),
      { numRuns: 300 },
    );
  });

  it("ASK-004 quotes only what was typed", async () => {
    await fc.assert(
      fc.property(anyText, (text) => {
        const asked = ask(text, CONTEXT);
        const quoted = [
          ...unclearOf(asked),
          ...("questions" in asked ? asked.questions : []).flatMap((one) => one.text.split(" … ")),
          ...("understood" in asked ? asked.understood : []).flatMap((one) =>
            one.text.split(" … "),
          ),
        ];
        for (const part of quoted) expect(text).toContain(part);
      }),
    );
  });

  it("ASK-001 gives the same answer to the same question", async () => {
    await fc.assert(
      fc.property(anyText, (text) => {
        expect(ask(text, CONTEXT)).toEqual(ask(text, CONTEXT));
      }),
    );
  });
});

describe("choices", () => {
  it("ASK-004 leaves an open choice off the board until the user has chosen", () => {
    const open = boardsOf("11/06/2027 open a shop");
    const [choice] = open.questions;
    expect(choice?.options).toEqual([
      { kind: "dates", from: "2027-06-11", to: "2027-06-11" },
      { kind: "dates", from: "2027-11-06", to: "2027-11-06" },
    ]);
    expect(open.boards[0].from).toBe(CURRENT.from);
    expect(open.kept).toContain("dates");
    const chosen = boardsOf("11/06/2027 open a shop", { [choice?.id ?? ""]: 1 });
    expect(chosen.questions).toEqual([]);
    expect(chosen.boards[0]).toMatchObject({ from: "2027-11-06", to: "2027-11-06" });
    expect(chosen.kept).not.toContain("dates");
  });

  it("ASK-004 asks which town is meant", () => {
    const [choice] = boardsOf("open a shop in Salem").questions;
    expect(choice?.options).toHaveLength(2);
    expect(boardsOf("open a shop in Salem", { [choice?.id ?? ""]: 1 }).boards[0].place.id).toBe(
      "salem-or",
    );
  });

  it("ASK-004 offers a listed word for a typing slip, but never puts it in unasked", () => {
    const text = "Jupter in Meenam and Saturn in Mesham";
    const open = boardsOf(text);
    expect(open.boards[0].placements.map(({ body }) => body)).toEqual(["saturn"]);
    expect(unclearOf(open)).toEqual(["Jupter", "Meenam"]);
    const [choice] = open.questions;
    expect(choice?.options).toEqual([{ kind: "word", word: "jupiter" }]);
    const mended = boardsOf(text, { [choice?.id ?? ""]: 0 });
    expect(mended.boards[0].placements.map(({ body }) => body)).toEqual(["jupiter", "saturn"]);
    expect(unclearOf(mended)).toEqual([]);
  });

  it("ASK-004 keeps the case ending of a word that is mended", () => {
    const text = "குரு கட்கத்தில்";
    const asked = ask(text, CONTEXT);
    const choice = "questions" in asked ? asked.questions[0] : undefined;
    expect(choice?.options).toEqual([{ kind: "word", word: "கடகம்" }]);
    expect(boardsOf(text, { [choice?.id ?? ""]: 0 }).boards[0].placements).toEqual([
      { body: "jupiter", chart: "D1", sign: 4, wish: "must" },
    ]);
  });

  it("ASK-004 lets the user say how two planets and two houses belong together", () => {
    const text = "Jupiter and Venus in 1 and 11";
    const [choice] = boardsOf(text).questions;
    expect(boardsOf(text, { [choice?.id ?? ""]: 0 }).boards).toHaveLength(12);
    expect(boardsOf(text, { [choice?.id ?? ""]: 1 }).boards).toHaveLength(48);
  });

  it("ASK-004 tells the month Chithirai from the star", () => {
    const text = "சித்திரையில் கடை திறக்க";
    const [choice] = boardsOf(text).questions;
    const month = boardsOf(text, { [choice?.id ?? ""]: 0 });
    expect(month.boards[0]).toMatchObject({ from: "2027-04-14", to: "2027-05-14" });
    const star = boardsOf(text, { [choice?.id ?? ""]: 1 });
    expect(star.ownerNakshatra).toBe(14);
  });

  it("ASK-004 ignores an answer that is not one of the options", () => {
    const text = "11/06/2027 open a shop";
    expect(boardsOf(text, { "dates@0": 7 })).toEqual(boardsOf(text));
  });
});

describe("what stays from the board before", () => {
  it("ASK-001 says which parts the question did not give", () => {
    const asked = boardsOf("Jupiter in Meenam");
    expect(asked.kept).toEqual(["dates", "place"]);
    expect(asked.boards[0]).toMatchObject({ from: CURRENT.from, to: CURRENT.to });
    expect(boardsOf("in Madurai").kept).toEqual(["pieces", "dates"]);
    expect(boardsOf("in Madurai").boards[0].placements).toEqual(CURRENT.placements);
  });

  it("ASK-001 starts an opening with an empty chart, and never in the past", () => {
    const asked = boardsOf("open a shop this year");
    expect(asked.boards[0]).toMatchObject({ placements: [], from: "2026-12-24", to: "2026-12-31" });
    expect(boardsOf("Jupiter in Meenam this year").boards[0].from).toBe("2026-01-01");
  });

  it("ASK-001 keeps the hours of the board and says so", () => {
    const current = { ...CURRENT, hours: { from: "09:00", to: "17:00" } };
    const asked = ask("Jupiter in Meenam", { ...CONTEXT, current });
    expect(asked).toMatchObject({
      kept: ["dates", "place", "hours"],
      boards: [{ hours: current.hours }],
    });
  });

  it("ASK-001 gives an open range an end and says that it is not from the question", () => {
    const asked = boardsOf("after Pongal 2027");
    expect(asked.kept).toContain("to");
    const later = boardsOf("Saturn in Meenam from 1 February 2030");
    expect(later.boards[0]).toMatchObject({ from: "2030-02-01", to: "2031-01-31" });
    expect(later.kept).toContain("to");
  });
});

describe("limits", () => {
  it("ASK-003 reads a question of the longest length and refuses one letter more", () => {
    const text = "Jupiter in Meenam ".padEnd(LONGEST_QUESTION, "x");
    expect(ask(text, CONTEXT).kind).toBe("boards");
    expect(ask(`${text}x`, CONTEXT)).toEqual({ kind: "tooLong", limit: LONGEST_QUESTION });
  });

  it("ASK-004 gives back a tangle with too many readings instead of picking some", () => {
    const pair = "Jupiter and Venus in 1 and 11, Sun and Moon in 2 and 3, ";
    const two = ask(pair, CONTEXT);
    expect("questions" in two && two.questions[0]?.options).toHaveLength(4);
    const tangles = [
      `${pair}Mars and Mercury in 4 and 5, Saturn and Rahu in 6 and 7`,
      "Sun in 1 or Moon in 2 and ".repeat(20),
      "Jupiter in 1 in D9 and Venus in 2 and ".repeat(15),
      "avoid Mars in 7 and Sun in 8, ".repeat(10),
    ];
    for (const text of tangles) {
      const asked = ask(text, CONTEXT);
      const why = "notUnderstood" in asked ? asked.notUnderstood.map((one) => one.why) : [];
      expect([text, why]).toEqual([text, expect.arrayContaining(["tooManyReadings"])]);
    }
  });

  it("ASK-002 and ASK-003 have no way to calculate, look at a clock or reach a network", () => {
    const files = globSync("src/ask/*.ts").filter((file) => !file.endsWith(".test.ts"));
    expect(files.length).toBeGreaterThan(10);
    for (const file of files) {
      const code = readFileSync(file, "utf8");
      for (const [, from = ""] of code.matchAll(/from "([^"]+)"/g)) {
        expect([file, from]).toEqual([
          file,
          expect.stringMatching(
            /^\.\/|^\.\.\/(?:present\/(?:contract|index)|places\/index)\.ts$|^\.\.\/units\//,
          ),
        ]);
      }
      expect(code).not.toMatch(
        /\bfetch\b|import\(|XMLHttp|Date\.now|new Date\(\)|Math\.random|Intl\./,
      );
    }
  });
});
