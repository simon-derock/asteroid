import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { Highlight, Language } from "./contract.ts";
import {
  answerAbout,
  type Finding,
  highlight,
  type JudgedFact,
  letThrough,
  type RuleFinding,
  type Strength,
} from "./door.ts";
import type { PracticalLimit } from "./phrasebook.ts";
import { phrasesIn } from "./phrases.ts";
import type { SkyFact, WithheldFact } from "./sky-facts.ts";
import { EVERY_FACT, EVERY_LIMIT } from "./testing/every-text.ts";
import { textProblems } from "./text-check.ts";

const LANGUAGES: readonly Language[] = ["ta", "en"];
const MOON_IN_ROHINI: SkyFact = { kind: "limb", value: { limb: "nakshatra", number: 4 } };
const JUPITER_FROM_MOON: SkyFact = { kind: "inHouse", body: "jupiter", from: "moon", house: 4 };
const FALLEN: WithheldFact = { kind: "dignity", body: "saturn", sign: 1, dignity: "debilitated" };

const gajakesari: Strength = {
  kind: "rule",
  id: "yoga.gajakesari.a",
  name: { ta: "கஜகேசரி யோகம்", en: "Gajakesari Yoga" },
  source: { text: "Jataka Parijata", verse: "7.116" },
  status: "approved",
  effect: "supports",
  holds: true,
  facts: [{ holds: true, fact: JUPITER_FROM_MOON }],
};

/** Every combination of status, effect and result, each with a name of its own. */
const someRules = fc
  .array(
    fc.record({
      status: fc.constantFrom("draft" as const, "approved" as const),
      effect: fc.constantFrom("supports" as const, "weakens" as const, "neutral" as const),
      holds: fc.boolean(),
      facts: fc.array(
        fc.record({
          holds: fc.boolean(),
          fact: fc.oneof(fc.constantFrom(...EVERY_FACT), fc.constant(FALLEN)),
        }),
        { maxLength: 4 },
      ),
    }),
    { maxLength: 12 },
  )
  .map((rules) =>
    rules.map(
      (rule, index): RuleFinding => ({
        kind: "rule",
        id: `rule.${index}`,
        name: { ta: `விதி <${index}>`, en: `Rule <${index}>` },
        source: { text: "Brihat Jataka", verse: `${index}.1` },
        ...rule,
      }),
    ),
  );
const someFindings = fc
  .tuple(someRules, fc.array(fc.constantFrom(...EVERY_LIMIT), { maxLength: 4 }))
  .map(([rules, limits]): readonly Finding[] => [
    ...rules,
    ...limits.map((limit) => ({ kind: "limit" as const, limit })),
  ]);
const someLanguage = fc.constantFrom(...LANGUAGES);

/** Written apart from the door, by the words of POS-001 in SPEC.md. */
const mayLeave = (finding: Finding): boolean =>
  finding.kind === "rule" &&
  [finding.status, finding.effect, String(finding.holds)].join() === "approved,supports,true";

describe("POS-001 only approved, supportive findings that hold leave the engine", () => {
  it("lets every one of them out, in order, and no other", async () => {
    await fc.assert(
      fc.property(someFindings, someLanguage, (findings, language) => {
        const { highlights } = letThrough(findings, language);
        const expected = findings.filter(mayLeave).map((finding) => (finding as RuleFinding).id);
        expect(highlights.map(({ id }) => id)).toEqual(expected);
      }),
    );
  });

  it("gives the same view whether or not the other findings were there", async () => {
    await fc.assert(
      fc.property(someFindings, someLanguage, (findings, language) => {
        const kept = findings.filter((finding) => finding.kind === "limit" || mayLeave(finding));
        expect(letThrough(findings, language)).toEqual(letThrough(kept, language));
      }),
    );
  });
});

describe("POS-002 a weakness cannot be passed", () => {
  it("does not compile", () => {
    const weak: RuleFinding = { ...gajakesari, effect: "weakens" };
    const draft: RuleFinding = { ...gajakesari, status: "draft" };
    const unmet: RuleFinding = { ...gajakesari, holds: false };
    const attempts = () => [
      // @ts-expect-error a finding of unknown effect is not a strength
      highlight(weak, "en"),
      // @ts-expect-error a draft is not a strength
      highlight(draft, "en"),
      // @ts-expect-error a rule that does not hold is not a strength
      highlight(unmet, "en"),
      // @ts-expect-error a literal weakness is refused as well
      highlight({ ...gajakesari, effect: "weakens" }, "en"),
    ];
    expect(attempts).toBeTypeOf("function");

    // @ts-expect-error a highlight has no field for a weakness
    const shown: Highlight = { id: "", title: "", reason: "", source: "", weakness: "" };
    // @ts-expect-error a fact that may be shown cannot be a debilitation
    const fact: SkyFact = FALLEN;
    expect([shown, fact]).toHaveLength(2);
  });
});

describe("POS-003 positive never means untrue", () => {
  it("names only conditions that hold, and only those of the rule itself", async () => {
    const ta = phrasesIn("ta");
    await fc.assert(
      fc.property(someRules, (rules) => {
        for (const { id, title, reason, source } of letThrough(rules, "ta").highlights) {
          const rule = rules.find((one) => one.id === id);
          const held = (rule?.facts ?? []).filter(({ holds }) => holds).map(({ fact }) => fact);
          const true_ = held.filter((fact): fact is SkyFact => fact !== FALLEN).map(ta.fact);
          expect(title).toBe(rule?.name.ta);
          expect(source).toBe(`பிருகத் ஜாதகம், சுலோகம் ${rule?.source.verse}`);
          const said = reason === ta.everyConditionMet() ? [] : reason.slice(0, -1).split("; ");
          expect(said).toEqual(true_);
        }
      }),
    );
  });

  it("explains a yoga by the facts behind it", () => {
    expect(highlight(gajakesari, "en")).toEqual({
      id: "yoga.gajakesari.a",
      title: "Gajakesari Yoga",
      reason: "Jupiter is in the 4th house from the Moon.",
      source: "Jataka Parijata, verse 7.116",
    });
    expect(highlight(gajakesari, "ta")).toEqual({
      id: "yoga.gajakesari.a",
      title: "கஜகேசரி யோகம்",
      reason: "சந்திரனுக்கு 4-ஆம் வீட்டில் குரு.",
      source: "ஜாதக பாரிஜாதம், சுலோகம் 7.116",
    });
  });

  it("still says why when nothing in the rule can be named", () => {
    const facts: readonly JudgedFact[] = [
      { holds: true, fact: FALLEN },
      { holds: false, fact: MOON_IN_ROHINI },
    ];
    expect(highlight({ ...gajakesari, facts }, "en").reason).toBe(
      "Every condition of this rule is met.",
    );
  });
});

describe("POS-004 asking about something the chart does not have", () => {
  const always: readonly [SkyFact] = [MOON_IN_ROHINI];
  const other: Strength = { ...gajakesari, id: "yoga.other", name: { ta: "வேறு", en: "Other" } };
  const unmet: RuleFinding = { ...gajakesari, holds: false };

  it("says so briefly and goes on with what the chart has", () => {
    expect(answerAbout(unmet, [unmet, other], always, "en")).toEqual({
      text: "Gajakesari Yoga is not part of this chart. This is what this chart has:",
      highlights: [highlight(other, "en")],
    });
    expect(answerAbout(unmet, [unmet, other], always, "ta").text).toBe(
      "இந்த ஜாதகத்தில் கஜகேசரி யோகம் இல்லை. இந்த ஜாதகத்தில் உள்ளவை:",
    );
  });

  it("has something to say when the chart has no strength on the list", () => {
    expect(answerAbout(unmet, [unmet], always, "en")).toEqual({
      text: "Gajakesari Yoga is not part of this chart. In this chart, the Moon is in Rohini.",
      highlights: [],
    });
  });

  it("confirms what is there", () => {
    expect(answerAbout(gajakesari, [gajakesari, other], always, "en")).toEqual({
      text: "Gajakesari Yoga is part of this chart.",
      highlights: [highlight(gajakesari, "en")],
    });
  });

  it("never lets the answer show whether a weakness is there", async () => {
    await fc.assert(
      fc.property(someRules, someLanguage, (rules, language) => {
        for (const rule of rules) {
          if (rule.status === "approved" && rule.effect === "supports") continue;
          const ask = (holds: boolean) => {
            const asked = { ...rule, holds };
            const findings = rules.map((one) => (one === rule ? asked : one));
            return answerAbout(asked, findings, always, language);
          };
          expect(ask(true)).toEqual(ask(false));
          expect(ask(true).text).not.toContain(rule.name[language]);
        }
      }),
    );
  });
});

describe("POS-005 practical facts are always shown", () => {
  it("lets every limit through, in order, with its own words", async () => {
    await fc.assert(
      fc.property(someFindings, someLanguage, (findings, language) => {
        const limits = findings.flatMap((one) => (one.kind === "limit" ? [one.limit] : []));
        expect(letThrough(findings, language).facts).toEqual(
          limits.map((limit) => ({ id: limit.kind, text: phrasesIn(language).limit(limit) })),
        );
      }),
    );
  });

  it.each<[PracticalLimit, string]>([
    [
      { kind: "birthTimeWithin", minutes: 15 },
      "The birth time is known to within about 15 minutes.",
    ],
    [
      { kind: "birthTimeUnknown" },
      "The birth time is not known, so only what stays the same all day is shown.",
    ],
    [
      { kind: "doctorsRange" },
      "Only times inside the range set by the doctor are shown. The doctor's decision comes first.",
    ],
  ])("states %o plainly", (limit, text) => {
    expect(phrasesIn("en").limit(limit)).toBe(text);
  });
});

describe("POS-006 the app says that it shows supportive factors only", () => {
  it("in both languages", () => {
    expect(phrasesIn("en").supportiveOnly()).toBe("Asteroid shows supportive factors only.");
    expect(phrasesIn("ta").supportiveOnly()).toBe("ஆஸ்டிராய்டு சாதகமான அம்சங்களை மட்டுமே காட்டும்.");
  });
});

describe("POS-007 what the door lets through", () => {
  it("holds no listed word", async () => {
    await fc.assert(
      fc.property(someFindings, someLanguage, (findings, language) => {
        const { highlights, facts } = letThrough(findings, language);
        const texts = [
          ...highlights.flatMap(({ title, reason, source }) => [title, reason, source]),
          ...facts.map(({ text }) => text),
        ];
        expect(texts.flatMap((text) => textProblems(text, language))).toEqual([]);
      }),
    );
  });
});
