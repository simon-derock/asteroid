import { describe, expect, it } from "vitest";
import { QUESTIONS } from "./testing/questions.ts";
import { seen, wanted } from "./testing/reading.ts";

describe("questions used while building the grammar", () => {
  it.each(QUESTIONS)("ASK-001 reads: %s", (text, reading) => {
    expect(seen(text)).toEqual(wanted(reading));
  });
});
