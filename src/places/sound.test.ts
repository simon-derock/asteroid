import { readFileSync } from "node:fs";
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { lettersOf, soundOf, soundsTyped, tidyTamil, withoutEnding } from "./sound.ts";
import { soundByRules } from "./testing/sound-rules.ts";

const sound = (name: string): string => soundOf(lettersOf(name));

describe("L10N-001 a place sounds the same in both scripts", () => {
  it.each([
    ["மதுரை", "Madurai", "Mathurai", "Maduray"],
    ["சென்னை", "Chennai", "Cennai", "CHENAI"],
    ["திருச்சி", "Tiruchi", "Thiruchchi", "Tiruchy"],
    ["தஞ்சாவூர்", "Thanjavur", "Tanjavoor", "Tanjāvūr"],
    ["காஞ்சிபுரம்", "Kanchipuram", "Kancheepuram", "Kaanchipuram"],
    ["கோழிக்கோடு", "Kozhikodu", "Kolikkodu"],
    ["பாளையம்", "Palayam", "Palaiyam", "Pālaiyam"],
    ["மைசூர்", "Mysoor", "Maisur"],
    ["மயிலாப்பூர்", "Mayilapur", "Mylapur"],
    ["ஐதராபாத்", "ஹைதராபாத்", "Hydarabad"],
    ["மகாபலிபுரம்", "Mahabalipuram", "மஹாபலிபுரம்"],
    ["ஓசூர்", "Hosur", "Osur", "ஹோசூர்"],
    ["குன்றத்தூர்", "Kundrathur"],
    ["குற்றாலம்", "Kutralam"],
    ["கிருஷ்ணகிரி", "Krishnagiri"],
    ["மீனாட்சிபுரம்", "Meenakshipuram", "Meenatchipuram", "Mīnākshipuram"],
    ["ஸ்ரீரங்கம்", "Srirangam", "Shrirangam", "ஶ்ரீரங்கம்"],
    ["செண்பகம்", "Senbagam", "Chembagam"],
    ["அரியலூர்", "Ariyalur", "Arialoor"],
    ["தி.நகர்", "தி நகர்", "Thi. Nagar", "thinagar"],
  ])("%s", (tamil, ...spellings) => {
    for (const spelling of spellings) expect(sound(spelling)).toBe(sound(tamil));
  });

  it.each([
    ["சிவகங்கை", "Sivaganga"],
    ["பாலக்காடு", "Palakkad"],
    ["ஈரோடு", "Erode"],
    ["வேலூர்", "Vellore"],
  ])("%s and %s differ only in the vowels at the end", (tamil, english) => {
    expect(withoutEnding(sound(tamil))).toBe(withoutEnding(sound(english)));
  });

  it("keeps different names apart", () => {
    const names = ["Karur", "Salem", "Theni", "Erode", "Madurai", "Palani", "Pazhani", "Kovai"];
    expect(new Set(names.map(sound)).size).toBe(names.length - 1);
  });

  it("reads Latin letters with marks", () => {
    expect(lettersOf("  São Paulo,  Łódź; Xi’an—Đà Nẵng ")).toBe("sao paulo lodz xian da nang");
    expect(lettersOf("Weißenfels Ærøskøbing Iğdır")).toBe("weissenfels aeroskobing igdir");
  });

  it("finds nothing to read in other scripts", () => {
    expect(lettersOf("北京 Москва !?")).toBe("");
  });
});

describe("L10N-001 Tamil as phones and old keyboards send it", () => {
  const right = "கொடைக்கானல்";
  it.each([
    ["decomposed signs", right.normalize("NFD")],
    ["signs before their letter", "ெகாைடக்கானல்"],
    ["the two halves of a sign in the wrong order", "காெடைக்கானல்"],
    ["joiners inside a word", "கொ\u200dடைக்\u200cகானல்"],
    ["a sign typed twice", "கொடைைக்கானல்"],
  ])("puts %s in order", (_, typed) => {
    expect(tidyTamil(typed)).toBe(right);
  });

  it("moves a sign to the letter after it when that letter has none", () => {
    expect(tidyTamil("காெசன்")).toBe("காசென்");
  });

  it("leaves well-formed Tamil alone", async () => {
    const letter = fc.constantFrom(..."கஙசஞடணதநபமயரலவழளறனஜஷஸஹ");
    const sign = fc.constantFrom("", "்", "ா", "ி", "ீ", "ு", "ூ", "ெ", "ே", "ை", "ொ", "ோ", "ௌ");
    const syllable = fc.tuple(letter, sign).map((parts) => parts.join(""));
    await fc.assert(
      fc.property(fc.array(syllable, { maxLength: 8 }), (syllables) => {
        expect(tidyTamil(syllables.join(""))).toBe(syllables.join("").normalize("NFC"));
      }),
    );
  });
});

describe("L10N-001 a name is never lost while it is being typed", () => {
  const NAMES = [
    "Chennai",
    "Kozhikode",
    "Meenatchipuram",
    "Mylapore",
    "Mysuru",
    "Senbagapuram",
    "Thoothukudi",
    "Lucknow",
    "New York",
    "Tiruchchirappalli",
    "Xi’an",
    "Wellington",
    "Wrocław",
    "Whitehorse",
    "Hyderabad",
    "சென்னை",
    "திருச்சிராப்பள்ளி",
    "கொடைக்கானல்",
    "கிருஷ்ணாபுரம்",
    "குற்றாலம்",
    "குன்றத்தூர்",
    "மீனாட்சிபுரம்",
    "தூத்துக்குடி",
  ];
  it.each(NAMES)("%s", (name) => {
    const whole = sound(name);
    for (let length = 1; length <= name.length; length++) {
      const typed = name.slice(0, length);
      expect(
        soundsTyped(typed).some((start) => whole.startsWith(start)),
        typed,
      ).toBe(true);
    }
  });

  it("reads a last Tamil letter without a sign as unfinished", () => {
    expect(soundsTyped("திருச")[0]).toBe("tirus");
    expect(soundsTyped("ம")).toEqual(["m"]);
  });

  it("reads கவு, Gou and Gow alike", () => {
    for (const typed of ["கவுண்டம்", "Kavundam", "Goundam", "Gowndam"]) {
      expect(soundsTyped(typed)).toContain("kavuntam");
    }
  });

  it.each(["", " ", "்", "!?", "北"])("finds no sound in %j", (typed) => {
    expect(soundsTyped(typed)).toEqual([]);
  });

  it("knows that a first H is silent", () => {
    expect(soundsTyped("H")).toEqual([""]);
    expect(soundsTyped("ஹ")).toEqual([""]);
  });
});

describe("the fast sound and the written rules agree", () => {
  it("on every name in the data", () => {
    const file: unknown = JSON.parse(readFileSync("data/places/places.json", "utf8"));
    const { names } = file as { names: readonly string[] };
    const different = names
      .flatMap((line) => line.split("|"))
      .map(lettersOf)
      .filter((letters) => soundOf(letters) !== soundByRules(letters));
    expect(different).toEqual([]);
  });

  it("on any letters", async () => {
    const letter = fc.constantFrom(..."abcdefghijklmnopqrstuvwxyz hhhcczyytdsnpgw 07");
    await fc.assert(
      fc.property(fc.string({ unit: letter, maxLength: 14 }), (text) => {
        const letters = lettersOf(text);
        expect(soundOf(letters)).toBe(soundByRules(letters));
      }),
      { numRuns: 20_000 },
    );
  });
});
