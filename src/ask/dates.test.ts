import { describe, expect, it } from "vitest";
import type { AskContext } from "./ask.ts";
import { ask, CONTEXT } from "./testing/world.ts";

/** The dates on the board, or what came back instead. */
function datesOf(text: string, today = CONTEXT.today): string {
  const asked = ask(text, { ...CONTEXT, today });
  if (asked.kind !== "boards") return asked.kind;
  const choices = asked.questions.flatMap(({ options }) =>
    options.map((one) => (one.kind === "dates" ? `${one.from} ${one.to}` : one.kind)),
  );
  if (choices.length > 0) return choices.join(" | ");
  const [{ from, to }] = asked.boards;
  return asked.kept.includes("dates") ? "kept" : `${from} ${asked.kept.includes("to") ? "…" : to}`;
}

describe("dates in words", () => {
  it.each([
    // The month that is running counts until its last day.
    ["March", "2026-02-28", "2026-03-01 2026-03-31"],
    ["March", "2026-03-31", "2026-03-01 2026-03-31"],
    ["March", "2026-04-01", "2027-03-01 2027-03-31"],
    ["next March", "2026-02-28", "2026-03-01 2026-03-31 | 2027-03-01 2027-03-31"],
    ["next March", "2026-03-01", "2027-03-01 2027-03-31"],
    ["coming March", "2026-02-28", "2026-03-01 2026-03-31"],
    ["this March", "2026-04-01", "2026-03-01 2026-03-31"],
    ["last March", "2026-03-31", "2025-03-01 2025-03-31"],
    ["last March", "2026-04-01", "2026-03-01 2026-03-31"],
    ["5 March", "2026-03-05", "2026-03-05 2026-03-05"],
    ["5 March", "2026-03-06", "2027-03-05 2027-03-05"],
    ["தை மாதம்", "2027-01-14", "2027-01-15 2027-02-12"],
    ["தை மாதம்", "2027-02-12", "2027-01-15 2027-02-12"],
    ["மார்கழி மாதம்", "2026-12-24", "2026-12-16 2027-01-14"],
    ["பொங்கல்", "2027-01-15", "2027-01-15 2027-01-15"],
    ["before Pongal", "2027-01-14", "2027-01-14 2027-01-14"],
  ])("ASK-001 reads %s on %s", (text, today, dates) => {
    expect(datesOf(text, today)).toBe(dates);
  });

  it.each([
    ["this week", "2026-12-20", "2026-12-14 2026-12-20"],
    ["this week", "2026-12-21", "2026-12-21 2026-12-27"],
    ["next week", "2026-12-27", "2026-12-28 2027-01-03"],
    ["next month", "2026-12-31", "2027-01-01 2027-01-31"],
    ["next month", "2026-01-31", "2026-02-01 2026-02-28"],
    ["within 1 month", "2026-01-31", "2026-01-31 2026-02-28"],
    ["within 1 month", "2028-01-31", "2028-01-31 2028-02-29"],
    ["this year", "2026-01-01", "2026-01-01 2026-12-31"],
    ["next year", "2026-12-31", "2027-01-01 2027-12-31"],
    ["வரும் வெள்ளிக்கிழமை", "2026-12-24", "2026-12-25 2026-12-25"],
    ["வரும் வெள்ளிக்கிழமை", "2026-12-25", "2027-01-01 2027-01-01"],
    ["this Friday", "2026-12-25", "2026-12-25 2026-12-25"],
    ["next Friday", "2026-12-25", "2027-01-01 2027-01-01"],
    ["Friday next week", "2026-12-24", "2027-01-01 2027-01-01"],
    ["Friday next month", "2026-12-24", "2027-01-01 2027-01-31"],
  ])("ASK-001 reads %s on %s", (text, today, dates) => {
    expect(datesOf(text, today)).toBe(dates);
  });

  it.each([
    ["29 February 2028", "2028-02-29 2028-02-29"],
    ["1 January 1900", "1900-01-01 1900-01-01"],
    ["31 December 2099", "2099-12-31 2099-12-31"],
    ["2099-12-31", "2099-12-31 2099-12-31"],
    ["January to June 2030", "2030-01-01 2030-06-30"],
    ["November 2027 to February", "2027-11-01 2028-02-29"],
    ["15/3/2027 to 20/3/2027", "2027-03-15 2027-03-20"],
    ["5th to 10th of March 2028", "2028-03-05 2028-03-10"],
    ["March 5, 2027", "2027-03-05 2027-03-05"],
    ["2027 March 5", "2027-03-05 2027-03-05"],
    ["25-03-27", "2027-03-25 2027-03-25"],
    ["தை 1 முதல் 10 வரை", "2027-01-15 2027-01-24"],
    ["March or April", "2027-03-01 2027-04-30"],
    ["March or May", "2027-03-01 2027-03-31 | 2027-05-01 2027-05-31"],
    ["March 10 to March 5", "2027-03-10 2028-03-05"],
    ["from March 2030", "2030-03-01 …"],
    ["புத்தாண்டு", "2027-04-14 2027-04-14 | 2027-01-01 2027-01-01"],
  ])("ASK-001 reads %s", (text, dates) => {
    expect(datesOf(text)).toBe(dates);
  });

  it("ASK-001 reads every word for a year with every word before it, in both purposes", () => {
    const years = ["வருஷம்", "வருடம்", "ஆண்டு", "வருஷத்தில்", "வருடத்துல", "year"];
    const which = [
      ["அடுத்த", "2027-01-01 2027-12-31", "2027-01-01 2027-12-31"],
      ["வரும்", "2027-01-01 2027-12-31", "2027-01-01 2027-12-31"],
      ["இந்த", "2026-12-24 2026-12-31", "2026-01-01 2026-12-31"],
    ] as const;
    for (const year of years) {
      for (const [word, opening, placing] of which) {
        for (const town of ["மதுரையில", "மதுரையில்", "மதுரை", "in Madurai"]) {
          const shop = `${word} ${year} ${town} கடை திறக்க நல்ல நேரம், காலையில்`;
          expect([shop, datesOf(shop)]).toEqual([shop, opening]);
          const chart = `${word} ${year} ${town} குரு கடகத்தில்`;
          expect([chart, datesOf(chart)]).toEqual([chart, placing]);
        }
      }
    }
  });

  it("ASK-004 never makes up a day that does not exist", () => {
    for (const text of [
      "29 February 2027",
      "31/4/2027",
      "1 January 1899",
      "after 31 December 2099",
      "before 2020",
      "Pongal 2050",
    ]) {
      expect([text, datesOf(text)]).toEqual([text, "nothingUnderstood"]);
    }
  });

  it("ASK-002 takes the start of a Tamil month from the engine, for the place that is asked", () => {
    const asked: string[] = [];
    const tamilMonthStart: AskContext["tamilMonthStart"] = (month, year, place) => {
      asked.push(place.id);
      return CONTEXT.tamilMonthStart(month, year, place);
    };
    ask("தை மாதம் மதுரையில்", { ...CONTEXT, tamilMonthStart });
    expect(new Set(asked)).toEqual(new Set(["madurai"]));
  });
});
