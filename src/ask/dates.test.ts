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

  /** The words that are given back, and "clean" when there are none. */
  function leftOf(text: string): string {
    const asked = ask(text, CONTEXT);
    const left = "notUnderstood" in asked ? asked.notUnderstood : [];
    return left.map((one) => one.text).join(", ") || "clean";
  }

  // Each answer was checked by hand against a calendar, from Thursday, 24 December 2026.
  it.each([
    ["from 5 to 10 March", "2027-03-05 2027-03-10"],
    ["5 முதல் 10 மார்ச் வரை", "2027-03-05 2027-03-10"],
    ["மார்ச் 5 முதல் 10 வரை", "2027-03-05 2027-03-10"],
    ["மார்ச் 5லிருந்து 10 வரை", "2027-03-05 2027-03-10"],
    ["மார்ச்சிலிருந்து மே வரை", "2027-03-01 2027-05-31"],
    ["மார்ச் முதல்", "2027-03-01 …"],
    ["மார்ச்சிலிருந்து", "2027-03-01 …"],
    ["மார்ச் வரை", "2026-12-24 2027-03-31"],
    ["மார்ச்சுக்குள்", "2026-12-24 2027-03-31"],
    ["மார்ச்சுக்கு முன்", "2026-12-24 2027-02-28"],
    ["மார்ச்சுக்கு பிறகு", "2027-04-01 …"],
    ["மார்ச்சுக்கும் மேக்கும் இடையில்", "2027-03-01 2027-05-31"],
    ["between March and May", "2027-03-01 2027-05-31"],
    ["between 5 and 10 March", "2027-03-05 2027-03-10"],
    ["between Pongal and April", "2027-01-15 2027-04-30"],
    ["March to May 2027", "2027-03-01 2027-05-31"],
    ["December to March 2027", "2026-12-01 2027-03-31"],
    ["December 2026 to March", "2026-12-01 2027-03-31"],
    ["in March next year", "2027-03-01 2027-03-31"],
    ["next year in March to May", "2027-03-01 2027-05-31"],
    ["5 March next year", "2027-03-05 2027-03-05"],
    ["in 2028, on 5 March", "2028-03-05 2028-03-05"],
    ["March to May, in 2028", "2028-03-01 2028-05-31"],
    ["next year Pongal", "2027-01-15 2027-01-15"],
    ["5 to 10 March 2028", "2028-03-05 2028-03-10"],
    ["March 5 2028 to 10", "2028-03-05 2028-03-10"],
    ["5 March to 10 March 2028", "2028-03-05 2028-03-10"],
    ["28 March", "2027-03-28 2027-03-28"],
    ["29 March", "2027-03-29 2027-03-29"],
    ["until today", "2026-12-24 2026-12-24"],
    ["24ஆம் தேதி", "2026-12-24 2026-12-24"],
    ["23ஆம் தேதி", "2027-01-23 2027-01-23"],
    ["next 200 days", "2026-12-24 2027-07-12"],
    ["from March 5, 2027 to March 9, 2027", "2027-03-05 2027-03-09"],
    ["from 5 March to 5 March", "2027-03-05 2027-03-05"],
    ["13/3/27 to 15/3/2027", "2027-03-13 2027-03-15"],
    ["2028ஆம் ஆண்டு மார்ச் 5", "2028-03-05 2028-03-05"],
    ["2028 March", "2028-03-01 2028-03-31"],
    ["in 3 months", "2026-12-24 2027-03-24"],
    ["within 3 weeks", "2026-12-24 2027-01-14"],
    ["next 3 weeks", "2026-12-24 2027-01-14"],
    ["next 10 days", "2026-12-24 2027-01-03"],
    ["within 10 days", "2026-12-24 2027-01-03"],
    ["after 3 months", "2027-03-25 …"],
    ["3 மாதத்துக்குள்", "2026-12-24 2027-03-24"],
    ["3 மாதத்தில்", "2026-12-24 2027-03-24"],
    ["3 மாதம் கழித்து", "2027-03-25 …"],
    ["3 மாதம் வரை", "2026-12-24 2027-03-24"],
    ["in 2 years", "2026-12-24 2028-12-24"],
    ["tomorrow", "2026-12-25 2026-12-25"],
    ["day after tomorrow", "2026-12-26 2026-12-26"],
    ["yesterday", "2026-12-23 2026-12-23"],
    ["from today to March", "2026-12-24 2027-03-31"],
    ["today until Pongal", "2026-12-24 2027-01-15"],
    ["from tomorrow", "2026-12-25 …"],
    ["until 5 March", "2026-12-24 2027-03-05"],
    ["by 5 March", "2026-12-24 2027-03-05"],
    ["before 5 March", "2026-12-24 2027-03-04"],
    ["after 5 March", "2027-03-06 …"],
    ["last week", "2026-12-14 2026-12-20"],
    ["last month", "2026-11-01 2026-11-30"],
    ["last year", "2025-01-01 2025-12-31"],
    ["5/3", "2027-03-05 2027-03-05 | 2027-05-03 2027-05-03"],
    ["5/5", "2027-05-05 2027-05-05"],
    ["13/3", "2027-03-13 2027-03-13"],
    ["5/3/27", "2027-03-05 2027-03-05 | 2027-05-03 2027-05-03"],
    ["2027/03/05", "2027-03-05 2027-03-05"],
    ["தை 29", "2027-02-12 2027-02-12"],
    ["1st of March", "2027-03-01 2027-03-01"],
    ["1st March 2028", "2028-03-01 2028-03-01"],
    ["5ஆம் தேதி", "2027-01-05 2027-01-05"],
    ["5ஆம் தேதி மார்ச்", "2027-03-05 2027-03-05"],
    ["31ஆம் தேதி", "2026-12-31 2026-12-31"],
    ["last Friday", "2026-12-18 2026-12-18"],
    ["this Monday", "2026-12-28 2026-12-28"],
    ["அடுத்த வெள்ளிக்கிழமை", "2026-12-25 2026-12-25 | 2027-01-01 2027-01-01"],
    ["இந்த மார்ச்", "2026-03-01 2026-03-31"],
    ["கடந்த மார்ச்", "2026-03-01 2026-03-31"],
    ["2027 முதல் 2030 வரை", "2027-01-01 2030-12-31"],
    ["2027க்குள்", "2026-12-24 2027-12-31"],
    ["2027க்கு பிறகு", "2028-01-01 …"],
    ["between 2027 and 2029", "2027-01-01 2029-12-31"],
    ["Pongal to Tamil new year", "2027-01-15 2027-04-14"],
    ["பொங்கலுக்கு முன்", "2026-12-24 2027-01-14"],
    ["பொங்கலுக்குப் பிறகு", "2027-01-16 …"],
    ["பொங்கல் முதல் சித்திரை மாதம் வரை", "2027-01-15 2027-05-14"],
  ])("ASK-001 reads every word of %s", (text, dates) => {
    const question = `Jupiter in Cancer, ${text}`;
    expect(datesOf(question)).toBe(dates);
    expect(leftOf(question)).toBe("clean");
  });

  it.each([
    ["3 months", "kept", "3, months"],
    ["within 500 days", "kept", "within, 500"],
    ["32 March", "kept", "32 March"],
    ["March 32", "kept", "March 32"],
    ["30 February", "kept", "30 February"],
    ["தை 30", "kept", "தை 30"],
    ["ஆடி 32", "kept", "ஆடி 32"],
    ["2028 பொங்கல்", "kept", "2028 பொங்கல்"],
    ["the second week of February", "2027-02-01 2027-02-28", "second, week"],
    ["last week of January", "2027-01-01 2027-01-31", "last, week"],
    ["மார்ச் முதல் வாரம்", "2027-03-01 2027-03-31", "வாரம்"],
    ["அடுத்த சனி கும்பத்தில்", "kept", "அடுத்த"],
  ])("ASK-004 gives back what it cannot use of %s", (text, dates, left) => {
    const question = `Jupiter in Cancer, ${text}`;
    expect(datesOf(question)).toBe(dates);
    expect(leftOf(question)).toBe(left);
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
