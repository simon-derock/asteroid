import { describe, expect, it } from "vitest";
import type { AskView, Language } from "../present/contract.ts";
import { textProblems } from "../present/index.ts";
import { askView } from "./ask-view.ts";
import { FRESH } from "./testing/fresh-questions.ts";
import { LATER_QUESTIONS } from "./testing/later-questions.ts";
import { QUESTIONS } from "./testing/questions.ts";
import { ask, CONTEXT } from "./testing/world.ts";

const viewOf = (
  text: string,
  language: Language = "en",
  answers: Readonly<Record<string, number>> = {},
): AskView => askView(ask(text, { ...CONTEXT, answers }), language);

const EVERY_QUESTION = [...QUESTIONS, ...LATER_QUESTIONS, ...FRESH].map(([text]) => text);

describe("a question as the reader sees it", () => {
  it("ASK-001 says in the language of the app what was understood", () => {
    const text =
      "Mesham lagnam, Jupiter in the 1st house, Venus not in Meenam, next year in Madurai";
    expect(viewOf(text)).toMatchObject({
      kind: "boards",
      purpose: "arrangement",
      understood: [
        "Madurai, Madurai, Tamil Nadu, India",
        "From 1 January 2027 to 31 December 2027",
        "Lagnam in Mesham",
        "Jupiter in the 1st house",
        "Venus not in Meenam",
      ],
    });
    expect(viewOf(text, "ta")).toMatchObject({
      understood: expect.arrayContaining(["லக்னத்தில் குரு", "மீனத்தில் சுக்கிரன் இல்லாதது"]),
    });
  });

  it("ASK-004 gives one reason for all words that share it", () => {
    expect(viewOf("Jupiter in Meenam blah blubb at 10 am").notUnderstood).toEqual([
      { words: ["blah", "blubb"], why: "Not a word the board knows" },
      { words: ["10 am"], why: "Please give a start and an end, such as 10 to 11" },
    ]);
  });

  it("ASK-004 offers each reading as one short text, and takes the chosen one", () => {
    const text = "11/06/2027 open a shop";
    const [question] = viewOf(text).questions;
    expect(question).toEqual({
      id: "dates@0",
      words: "11/06/2027",
      text: "Which dates do you mean?",
      options: ["11 June 2027", "6 November 2027"],
    });
    const chosen = viewOf(text, "en", { "dates@0": 1 });
    expect(chosen.questions).toEqual([]);
    expect(chosen).toMatchObject({ understood: expect.arrayContaining(["6 November 2027"]) });
  });

  it("ASK-001 says which parts stayed as they were", () => {
    expect(viewOf("Jupiter in Meenam")).toMatchObject({
      kept: "Not in your question, so as before: dates and place.",
    });
    expect(viewOf("open a shop on 11/06/2027")).toMatchObject({
      kept: "Not in your question, so as before: place.",
    });
  });

  it.each(["en", "ta"] as const)(
    "POS-004 answers what Asteroid leaves alone kindly, without a board, in %s",
    (language) => {
      const about = viewOf("when will I die in 2027", language);
      const health = viewOf("will my disease be cured in March", language);
      const birth = viewOf("c-section on 5 March", language);
      expect([about.kind, health.kind, birth.kind]).toEqual([
        "notAnswered",
        "notAnswered",
        "doctorFirst",
      ]);
      for (const view of [about, health, birth]) {
        expect(view).not.toHaveProperty("boards");
        expect(view).toMatchObject({ notUnderstood: [], questions: [], text: expect.any(String) });
      }
    },
  );

  it.each(["en", "ta"] as const)("POS-005 names someone to call now, in %s", (language) => {
    const view = viewOf("I want to end my life this year", language);
    expect(view).toMatchObject({ kind: "reachOut", call: { number: "14416" } });
    expect(view).not.toHaveProperty("boards");
    expect(view.kind === "reachOut" && view.call?.text).toContain("14416");
  });

  it.each(["en", "ta"] as const)(
    "POS-007 and L10N-001 hold for every text about every question in %s",
    (language) => {
      for (const text of EVERY_QUESTION) {
        const view = viewOf(text, language);
        const written = [
          ...(view.kind === "boards" ? [...view.understood, view.kept ?? ""] : [view.text]),
          ...view.notUnderstood.map(({ why }) => why),
          ...view.questions.flatMap((one) => [one.text, ...one.options]),
        ]
          // The towns of the test have English names only, and a slip may be in either script.
          .filter((one) => !/Tamil Nadu|India|States|Kingdom|Canada|Singapore/.test(one))
          .filter(
            (one) =>
              !view.questions.some(
                ({ id, options }) => id.startsWith("spelling") && options.includes(one),
              ),
          );
        for (const one of written)
          expect([text, one, textProblems(one, language)]).toEqual([text, one, []]);
      }
    },
  );
});
