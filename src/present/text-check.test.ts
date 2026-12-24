import { describe, expect, it } from "vitest";
import type { Language } from "./contract.ts";
import { everyPhrase, everyTerm, type NamedText } from "./testing/every-text.ts";
import { textProblems } from "./text-check.ts";
import { ALLOWED_TEXTS, ENGLISH_WORDS, TAMIL_WORDS } from "./word-list.ts";

const LANGUAGES: readonly Language[] = ["ta", "en"];
const everyText = (language: Language): readonly NamedText[] => [
  ...everyTerm(language),
  ...everyPhrase(language),
];
const kinds = (text: string, language: Language) =>
  textProblems(text, language).map(({ kind }) => kind);

describe("POS-007 no negative, frightening or guaranteeing word", () => {
  it.each(LANGUAGES)("is in any term or phrase in %s", (language) => {
    const found = everyText(language).flatMap(([from, text]) =>
      textProblems(text, language).map((problem) => ({ from, text, ...problem })),
    );
    expect(found).toEqual([]);
  });

  it.each([
    ["en", "This is a bad time", "negative"],
    ["en", "Jupiter is weakened here", "negative"],
    ["en", "WARNING", "frightening"],
    ["en", "He died young", "frightening"],
    ["en", "Kala-Sarpa yoga", "frightening"],
    ["en", "You will be rich", "guarantee"],
    ["en", "You’ll like it", "guarantee"],
    ["en", "100% correct", "guarantee"],
    ["en", "Rahu Kalam ends at 09:00", "timeToAvoid"],
    ["ta", "செவ்வாய் தோஷம் உள்ளது", "negative"],
    ["ta", "நாகதோஷத்தை", "negative"],
    ["ta", "குரு நீசம்", "negative"],
    ["ta", "கடன்களால்", "negative"],
    ["ta", "மரணத்திற்கு", "frightening"],
    ["ta", "அகாலமரணம்", "frightening"],
    ["ta", "ஆபத்தான நேரம்", "frightening"],
    ["ta", "நோய்", "frightening"],
    ["ta", "நோயிலிருந்து", "frightening"],
    ["ta", "பயமுறுத்தும்", "frightening"],
    ["ta", "அஷ்டமச்சனி", "frightening"],
    ["ta", "நிச்சயமாக நடக்கும்", "guarantee"],
    ["ta", "நீங்கள் செல்வம் பெறுவீர்கள்", "guarantee"],
    ["ta", "வெற்றி பெறுவது", "guarantee"],
    ["ta", "இராகு காலம்", "timeToAvoid"],
    ["ta", "ராகுகாலம்", "timeToAvoid"],
    ["ta", "இதைத் தவிர்க்கவும், தவிர்த்தல்", "timeToAvoid"],
  ] as const)("finds it in %s: %s", (language, text, kind) => {
    expect(kinds(text, language)).toContain(kind);
  });

  it.each([
    ["ta", "சந்தோஷமான நாள்", "joy, not தோஷம்"],
    ["ta", "சாப்பாடு", "food, not சாபம்"],
    ["ta", "நீச்சல் வீரர்கள்", "swimmers, not நீசம் or பெறுவீர்கள்"],
    ["ta", "இதைத் தவிர", "except, not avoid"],
    ["ta", "பயன்", "use, not fear"],
    ["ta", "அச்சிடுக", "print, not fear"],
    ["ta", "நாசா", "NASA, not ruin"],
    ["ta", "அஸ்தம் நட்சத்திரம், சூரிய அஸ்தமனம்", "a nakshatra and sunset, not combust"],
    ["ta", "ராகு காலை 6:27 வரை", "Rahu and a morning time, not ராகு காலம்"],
    ["en", "Pooram, Pooradam", "names, not poor"],
    ["en", "The records are certain only for the main city", "a limit, not a promise"],
    ["en", "The diet of birds", "not die"],
    ["en", "It will be removed", "what a button does, not a prediction"],
  ] as const)("leaves alone in %s: %s (%s)", (language, text, _meaning) => {
    expect(textProblems(text, language)).toEqual([]);
  });

  it("is not fooled by invisible signs or letters typed in two parts", () => {
    expect(kinds("மர\u200Cணம்", "ta")).toEqual(["frightening"]);
    expect(kinds("தோஷம்".normalize("NFD"), "ta")).toEqual(["negative"]);
    expect(kinds("de\u00ADath", "en")).toEqual(["frightening"]);
  });

  it("also reports a word of the other language", () => {
    expect(textProblems("Good நேரம்", "en")).toEqual([{ kind: "script", found: "நேரம்" }]);
  });

  it("has no empty or repeated entry in its lists", () => {
    for (const words of [ENGLISH_WORDS, TAMIL_WORDS]) {
      const entries = Object.values(words).flatMap((list) =>
        list.split(",").map((entry) => entry.trim()),
      );
      expect(entries.filter((entry, i) => entry === "" || entries.indexOf(entry) !== i)).toEqual(
        [],
      );
    }
  });
});

describe("a listed word is allowed only with a reason, and only in its place", () => {
  it("gives a reason for every exception", () => {
    expect(ALLOWED_TEXTS.filter(({ reason }) => reason.trim().length < 20)).toEqual([]);
  });

  it("has no exception that nothing needs any more", () => {
    const unused = ALLOWED_TEXTS.filter((entry) => {
      const others = ALLOWED_TEXTS.filter((other) => other !== entry);
      return everyText(entry.language).every(
        ([, text]) => textProblems(text, entry.language, others).length === 0,
      );
    });
    expect(unused).toEqual([]);
  });

  it("still finds the word everywhere else", () => {
    expect(kinds("கண்டம்", "ta")).toEqual([]);
    expect(kinds("கண்டம் எனும் யோகம்", "ta")).toEqual([]);
    expect(kinds("உயிருக்கு கண்டம்", "ta")).toEqual(["frightening"]);
    expect(kinds("கண்டம் உண்டு", "ta")).toEqual(["frightening"]);
  });
});

describe("POS-008 times to avoid", () => {
  it.each(LANGUAGES)("are not named by any term or phrase in %s", (language) => {
    const named = everyText(language).filter(([, text]) =>
      kinds(text, language).includes("timeToAvoid"),
    );
    expect(named).toEqual([]);
  });
});
