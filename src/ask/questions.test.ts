import { describe, expect, it } from "vitest";
import { FRESH } from "./testing/fresh-questions.ts";
import { LATER_QUESTIONS } from "./testing/later-questions.ts";
import { QUESTIONS } from "./testing/questions.ts";
import { seen, wanted } from "./testing/reading.ts";

describe("questions used while building the grammar", () => {
  it.each([...QUESTIONS, ...LATER_QUESTIONS])("ASK-001 reads: %s", (text, reading) => {
    expect(seen(text)).toEqual(wanted(reading));
  });
});

/** Not read as a person would. `it.fails` tells when a change to the grammar mends one. */
const MISSED: ReadonlySet<string> = new Set([
  "Mars in 10, Saturn in 11, lagna Mesha, year 2030",
  "I would like Venus in the seventh but not Saturn in the first",
  "shop opening on the 25th",
  "I run a bakery and want a second shop, sometime in summer",
  "சொந்தமா தொழில் ஆரம்பிக்க எப்போ நல்ல காலம்",
]);

describe("questions written after the grammar was finished", () => {
  it.each(FRESH.filter(([text]) => !MISSED.has(text)))("ASK-001 reads: %s", (text, reading) => {
    expect(seen(text)).toEqual(wanted(reading));
  });

  it.fails.each(FRESH.filter(([text]) => MISSED.has(text)))(
    "ASK-001 misses: %s",
    (text, reading) => {
      expect(seen(text)).toEqual(wanted(reading));
    },
  );
});
