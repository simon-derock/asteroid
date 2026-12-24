import { describe, expect, it } from "vitest";
import type { Bilingual, Exactly } from "./bilingual.ts";
import type { Language } from "./contract.ts";
import type { Phrasebook } from "./phrasebook.ts";
import { strayWords } from "./script.ts";
import { TAMIL } from "./tamil.ts";
import { everyPhrase, everyTerm } from "./testing/every-text.ts";

const LANGUAGES: readonly Language[] = ["ta", "en"];

describe("L10N-001 neither language mixes in the other", () => {
  it.each(LANGUAGES)("holds for every term and phrase in %s", (language) => {
    const texts = [...everyTerm(language), ...everyPhrase(language)];
    expect(texts.length).toBeGreaterThan(1000);
    expect(texts.filter(([, text]) => strayWords(text, language).length > 0)).toEqual([]);
  });

  it("finds a word of the other script, also inside another word", () => {
    expect(strayWords("Moon in ரோகிணி", "en")).toEqual(["ரோகிணி"]);
    expect(strayWords("சந்திரன் Rohini", "ta")).toEqual(["Rohini"]);
    expect(strayWords("Lagnaம்", "ta")).toEqual(["Lagnaம்"]);
  });

  it("allows chart numbers such as D9 in Tamil, and nothing that only looks like one", () => {
    expect(strayWords("D9 லக்னம், D60", "ta")).toEqual([]);
    expect(strayWords("D9a", "ta")).toEqual(["D", "a"]);
    expect(strayWords("AD90", "ta")).toEqual(["AD"]);
  });
});

describe("L10N-002 a missing translation does not compile", () => {
  it("holds for a term, a list and a phrase", () => {
    // @ts-expect-error the Tamil form is missing
    const term: Bilingual = { en: "Sun" };
    // @ts-expect-error the second name is missing
    const list: Exactly<2, Bilingual> = [{ ta: "சூரியன்", en: "Sun" }];
    const { until: _, ...rest } = TAMIL;
    // @ts-expect-error the phrase `until` is missing
    const book: Phrasebook = rest;
    expect([term, list, book]).toHaveLength(3);
  });

  it.each(LANGUAGES)("and no text in %s is empty, untrimmed or unfinished", (language) => {
    const texts = [...everyTerm(language), ...everyPhrase(language)];
    const bad = /^$|^\s|\s$|\s{2}|undefined|null|NaN|\[object/;
    expect(texts.filter(([, text]) => bad.test(text))).toEqual([]);
  });

  it("and both languages have the same number of texts", () => {
    expect(everyTerm("ta")).toHaveLength(everyTerm("en").length);
    expect(everyPhrase("ta")).toHaveLength(everyPhrase("en").length);
  });

  it("and Tamil is written in composed Unicode, so it can be compared and searched", () => {
    const texts = [...everyTerm("ta"), ...everyPhrase("ta")].map(([, text]) => text);
    expect(texts.filter((text) => text !== text.normalize("NFC"))).toEqual([]);
  });
});
