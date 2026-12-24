import { describe, expect, it } from "vitest";
import { type AllowedText, textProblems } from "../../present/index.ts";
import { en } from "./en.ts";
import { ta } from "./ta.ts";

/** Every text in a language file. Functions are called with numbers, which belong to neither. */
function texts(value: unknown, path = ""): readonly (readonly [string, string])[] {
  if (typeof value === "string" || typeof value === "number") return [[path, String(value)]];
  if (typeof value === "function")
    return texts(value(path.endsWith("clock") ? "07:12" : 7, 12, 5, 2027), path);
  if (typeof value !== "object" || value === null) return [];
  return Object.entries(value).flatMap(([key, inner]) => texts(inner, `${path}.${key}`));
}

const addresses = /\.(url|licenceUrl)$/;
const own = (all: ReturnType<typeof texts>) =>
  all.filter(([path]) => path !== ".otherLanguage" && !addresses.test(path));

describe("words", () => {
  it("L10N-001 has no Latin letters in Tamil and no Tamil letters in English", () => {
    for (const [path, text] of own(texts(ta))) expect(text, path).not.toMatch(/[A-Za-z]/);
    for (const [path, text] of own(texts(en))) expect(text, path).not.toMatch(/\p{Script=Tamil}/u);
  });

  it("POS-007 holds no negative and no guaranteeing word in either language", () => {
    const allowed: readonly AllowedText[] = [
      {
        language: "en",
        text: "it promises nothing",
        reason: "About says that the app gives no promise.",
      },
      {
        language: "ta",
        text: "எதற்கும் வாக்குறுதி தருவதில்லை",
        reason: "About says that the app gives no promise.",
      },
    ];
    for (const [language, words] of Object.entries({ en, ta })) {
      for (const [path, text] of own(texts(words))) {
        expect(textProblems(text, language as "en" | "ta", allowed), `${language}${path}`).toEqual(
          [],
        );
      }
    }
  });

  it("L10N-001 names the other language in its own letters, so people can find it", () => {
    expect(en.otherLanguage).toBe("தமிழ்");
    expect(ta.otherLanguage).toBe("English");
  });

  it("L10N-002 has the same texts in both languages, none of them empty", () => {
    expect(texts(ta).map(([path]) => path)).toEqual(texts(en).map(([path]) => path));
    for (const [path, text] of [...texts(ta), ...texts(en)]) expect(text.trim(), path).not.toBe("");
  });

  it("names every month and weekday once", () => {
    for (const words of [en, ta]) {
      expect(new Set(words.months).size).toBe(12);
      expect(new Set(words.weekdays).size).toBe(7);
    }
  });

  it("POS-006 says on the About page that only supportive factors are shown", () => {
    expect(en.about.strengths).toContain("supportive factors only");
    expect(ta.about.strengths).toContain("சாதகமான அம்சங்களை மட்டுமே");
  });

  it("DATA-001 credits every data source, with GeoNames under its licence", () => {
    for (const words of [en, ta]) {
      const links = words.about.credits.map((credit) => credit.licenceUrl);
      expect(links).toContain("https://creativecommons.org/licenses/by/4.0/");
      expect(words.about.credits).toHaveLength(5);
    }
  });
});
