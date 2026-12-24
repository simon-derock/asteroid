import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { type Token, tokensOf } from "./text.ts";

const shown = (token: Token): string | number => {
  switch (token.kind) {
    case "word":
      return token.word;
    case "number":
      return token.value;
    case "clock":
      return `${token.hour}:${token.minute}`;
    case "date":
      return token.parts.join("|");
    case "mark":
      return `<${token.mark}>`;
  }
};
const short = (text: string) => tokensOf(text).map(shown);

describe("tokensOf", () => {
  it("ASK-004 keeps the exact words and their places", () => {
    const text = "  குருவை  11ல், Śani’s?";
    for (const token of tokensOf(text)) {
      expect(text.slice(token.start, token.end)).toBe(token.text);
    }
    expect(tokensOf(text).map((token) => token.text)).toEqual([
      "குருவை",
      "11",
      "ல்",
      ",",
      "Śani’s",
      "?",
    ]);
  });

  it("ASK-004 loses nothing but white space, whatever is typed", async () => {
    const anything = fc.oneof(
      fc.string({ unit: "binary" }),
      fc.string({ unit: fc.constantFrom(..."குரு்ொெளை௧9.:/-, amp’\n\u200d😀") }),
    );
    await fc.assert(
      fc.property(anything, (text) => {
        const kept = tokensOf(text).map((token) => token.text);
        expect(kept.join("").replace(/\s/g, "")).toBe(text.replace(/\s/g, ""));
      }),
    );
  });

  it("ASK-003 reads numbers, times and dates in the forms people use", () => {
    expect(short("11ல் 11th 11-ஆம்")).toEqual([11, "ல்", 11, "th", 11, "<dash>", "ஆம்"]);
    expect(short("௧௧ல்")).toEqual([11, "ல்"]);
    expect(short("9:30 9.30 09:05")).toEqual(["9:30", "9:30", "9:5"]);
    expect(short("9.60 25:10")).toEqual([9, "<stop>", 60, 25, "<quiet>", 10]);
    expect(short("2027-03-15 15/3/2027 15.03.27 15/3")).toEqual([
      "2027|3|15",
      "15|3|2027",
      "15|3|27",
      "15|3",
    ]);
    expect(short("9 a.m. 5 p.m")).toEqual([9, "am", 5, "pm"]);
    expect(short("1,5")).toEqual([1, "<comma>", 5]);
  });
});
