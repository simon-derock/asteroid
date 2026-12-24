import { describe, expect, it } from "vitest";
import type { Bilingual } from "./bilingual.ts";
import { glossary } from "./glossary.ts";
import { acceptedNames } from "./spellings.ts";
import {
  CALENDAR_MONTHS,
  CHART_NAMES,
  CONCEPTS,
  DASA_LEVELS,
  KARANAS,
  NAKSHATRAS,
  nakshatraTerm,
  PIECES,
  SIGNS,
  sourceTitle,
  TAMIL_MONTHS,
  TITHIS,
  termsIn,
  tithiTerm,
  WEEKDAYS,
  YOGAS,
} from "./terms.ts";

const GROUPS: Readonly<Record<string, readonly Bilingual[]>> = {
  pieces: Object.values(PIECES),
  "short pieces": Object.values(PIECES).map(({ short }) => short),
  signs: Object.values(SIGNS),
  "short signs": Object.values(SIGNS).map(({ short }) => short),
  nakshatras: NAKSHATRAS,
  tithis: TITHIS,
  yogas: YOGAS,
  karanas: Object.values(KARANAS),
  weekdays: WEEKDAYS,
  "Tamil months": TAMIL_MONTHS,
  "calendar months": CALENDAR_MONTHS,
  charts: Object.values(CHART_NAMES),
  "dasa levels": DASA_LEVELS,
  concepts: Object.values(CONCEPTS),
};

describe("L10N-003 one glossary", () => {
  it("is what docs/glossary.md says", async () => {
    await expect(glossary()).toMatchFileSnapshot("../../docs/glossary.md");
  });

  it.each(Object.entries(GROUPS))("gives no two %s the same name", (_, terms) => {
    expect(new Set(terms.map(({ ta }) => ta)).size).toBe(terms.length);
    expect(new Set(terms.map(({ en }) => en)).size).toBe(terms.length);
  });

  it("names the 30 tithis with their paksha, except Pournami and Amavasai", () => {
    expect(TITHIS).toHaveLength(30);
    expect(tithiTerm(8)).toEqual({ ta: "வளர்பிறை அஷ்டமி", en: "Valarpirai Ashtami" });
    expect(tithiTerm(15)).toEqual({ ta: "பௌர்ணமி", en: "Pournami" });
    expect(tithiTerm(16)).toEqual({ ta: "தேய்பிறை பிரதமை", en: "Theipirai Prathamai" });
    expect(tithiTerm(30)).toEqual({ ta: "அமாவாசை", en: "Amavasai" });
  });

  it("uses the names that SPEC.md uses", () => {
    const signs = Object.values(SIGNS).map(({ en }) => en);
    expect(signs.join(" ")).toBe(
      "Mesham Rishabam Mithunam Kadagam Simmam Kanni Thulam Viruchigam Dhanusu Magaram Kumbam Meenam",
    );
    expect(nakshatraTerm(6).en).toBe("Thiruvathirai");
    expect(YOGAS[23].en).toBe("Shukla");
    expect(TAMIL_MONTHS[8].en).toBe("Margazhi");
  });

  it.each([0, 28, 1.5, Number.NaN])("refuses nakshatra %s", (number) => {
    expect(() => nakshatraTerm(number)).toThrow(RangeError);
  });

  it("refuses a source text without a Tamil title", () => {
    expect(() => sourceTitle("Some other text")).toThrow(RangeError);
    expect(() => sourceTitle("toString")).toThrow(RangeError);
  });

  it("gives the interface its names in one language", () => {
    const terms = termsIn("ta");
    expect(terms.signs[3]).toEqual({ name: "கடகம்", short: "கட" });
    expect(terms.bodies.lagnam).toEqual({ name: "லக்னம்", short: "லக்" });
    expect(terms.nakshatras).toHaveLength(27);
    expect(terms.charts.D9).toBe("நவாம்சம்");
  });
});

describe("names that people may type", () => {
  const names = acceptedNames();
  const tithis = [...names.pakshaTithis, names.pournami, names.amavasai];
  const groups = Object.entries({ ...names, pakshaTithis: tithis }).filter(
    ([group]) => group !== "pournami" && group !== "amavasai",
  );

  it.each(groups)("mean one entry each within %s", (_, group) => {
    const all = Object.values(group as Readonly<Record<string, readonly string[]>>).flat();
    expect(all.filter((name, index) => all.indexOf(name) !== index)).toEqual([]);
  });

  it("are trimmed, not empty, in lower case and in composed Unicode", () => {
    const all = groups.flatMap(([, group]) => Object.values(group).flat() as string[]);
    expect(all.filter((name) => name !== name.trim().toLowerCase().normalize("NFC"))).toEqual([]);
    expect(all).not.toContain("");
  });

  it("begin with the approved Tamil and English forms", () => {
    expect(names.pieces.jupiter.slice(0, 2)).toEqual(["குரு", "jupiter"]);
    expect(names.signs[4].slice(0, 2)).toEqual(["கடகம்", "kadagam"]);
    expect(names.nakshatras[26]?.slice(0, 2)).toEqual(["ரேவதி", "revathi"]);
    expect(names.amavasai.slice(0, 2)).toEqual(["அமாவாசை", "amavasai"]);
  });
});
