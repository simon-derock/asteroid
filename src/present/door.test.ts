import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { Highlight, Language } from "./contract.ts";
import {
  answerAbout,
  type Finding,
  highlight,
  letThrough,
  type RuleFinding,
  type Strength,
} from "./door.ts";
import type { PracticalLimit } from "./phrasebook.ts";
import { phrasesIn } from "./phrases.ts";
import { type JudgedCondition, reasonsOf } from "./reasons.ts";
import type { SkyFact } from "./sky-facts.ts";
import { EVERY_LIMIT } from "./testing/every-text.ts";
import { judged, LEAVES, someTrace } from "./testing/some-traces.ts";
import { textProblems } from "./text-check.ts";

const LANGUAGES: readonly Language[] = ["ta", "en"];
const MOON_IN_ROHINI: SkyFact = { kind: "limb", value: { limb: "nakshatra", number: 4 } };
const HOLDS: JudgedCondition & { readonly holds: true } = {
  condition: { kind: "inHouse", body: "jupiter", from: "moon" },
  values: { kind: "inHouse", house: 4 },
  holds: true,
  of: [],
};
const UNMET: JudgedCondition = { ...HOLDS, values: { kind: "inHouse", house: 5 }, holds: false };

const gajakesari: Strength = {
  kind: "rule",
  id: "yoga.gajakesari.a",
  name: { ta: "கஜகேசரி யோகம்", en: "Gajakesari Yoga" },
  source: { text: "Jataka Parijata", verse: "7.116" },
  status: "approved",
  effect: "supports",
  trace: HOLDS,
};

/** Every combination of status, effect and result, each with a name of its own. */
const someRules = fc
  .array(
    fc.record({
      status: fc.constantFrom("draft" as const, "approved" as const),
      effect: fc.constantFrom("supports" as const, "weakens" as const, "neutral" as const),
      trace: someTrace,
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
  [finding.status, finding.effect, String(finding.trace.holds)].join() === "approved,supports,true";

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
    const unmet: RuleFinding = { ...gajakesari, trace: UNMET };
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
    const fact: SkyFact = {
      kind: "dignity",
      body: "saturn",
      sign: 1,
      // @ts-expect-error a fact that may be shown cannot be a debilitation
      dignity: "debilitated",
    };
    expect([shown, fact]).toHaveLength(2);
  });
});

describe("POS-003 positive never means untrue", () => {
  /** Written apart from `reasonsOf`: every leaf with the parts above it, outermost first. */
  function leavesWithParents(
    trace: JudgedCondition,
    parents: readonly JudgedCondition[] = [],
  ): readonly (readonly JudgedCondition[])[] {
    const path = [...parents, trace];
    return trace.of.length === 0
      ? [path]
      : trace.of.flatMap((part) => leavesWithParents(part, path));
  }

  it("names only conditions that hold, and only where all around them holds", async () => {
    await fc.assert(
      fc.property(someTrace, (trace) => {
        const expected = leavesWithParents(trace)
          .filter((path) => path.every(({ holds, condition }) => holds && condition.kind !== "not"))
          .flatMap((path) => {
            const { condition } = path.at(-1) as JudgedCondition;
            return LEAVES.find((leaf) => leaf.condition === condition)?.tells ?? [];
          });
        expect(reasonsOf(trace)).toEqual(expected);
      }),
    );
  });

  it("says each of them once, and nothing else", async () => {
    const ta = phrasesIn("ta");
    await fc.assert(
      fc.property(someRules, (rules) => {
        for (const { id, title, reason, source } of letThrough(rules, "ta").highlights) {
          const rule = rules.find((one) => one.id === id) as RuleFinding;
          const true_ = new Set(reasonsOf(rule.trace).map(ta.fact));
          expect(title).toBe(rule.name.ta);
          expect(source).toBe(`பிருகத் ஜாதகம், செய்யுள் ${rule.source.verse}`);
          const said = reason === ta.everyConditionMet() ? [] : reason.slice(0, -1).split("; ");
          expect(said).toEqual([...true_]);
        }
      }),
    );
  });

  it.each(LEAVES.map((leaf) => [leaf.condition, leaf] as const))("reads %o", (_, leaf) => {
    expect(reasonsOf(judged(leaf, true))).toEqual(leaf.tells ? [leaf.tells] : []);
    expect(reasonsOf(judged(leaf, false))).toEqual([]);
  });

  it("says which house a planet rules when the rule names it by that house", () => {
    const lords = [
      { house: 9, planet: "mars" },
      { house: 10, planet: "venus" },
    ] as const;
    const trace: JudgedCondition = {
      condition: { kind: "together", bodies: ["mars", "venus"] },
      values: { kind: "together", signs: [{ sign: 8 }, { sign: 8 }] },
      lords,
      holds: true,
      of: [],
    };
    expect(reasonsOf(trace)).toEqual([
      { kind: "ownsHouse", body: "mars", houses: [9] },
      { kind: "ownsHouse", body: "venus", houses: [10] },
      { kind: "together", bodies: ["mars", "venus"], chart: "D1", sign: 8 },
    ]);
    // Nothing is said of the lords when the rest of the condition cannot be told either.
    const hidden = { kind: "dignity", sign: 4, dignities: ["debilitated"] } as const;
    const weak = { kind: "dignity", body: "mars", oneOf: ["debilitated"] } as const;
    expect(reasonsOf({ ...trace, condition: weak, values: hidden })).toEqual([]);
  });

  it("refuses values that belong to another condition", () => {
    const mixed: JudgedCondition = { ...HOLDS, values: { kind: "inSign", sign: 4 } };
    expect(() => reasonsOf(mixed)).toThrow(TypeError);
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
      source: "ஜாதக பாரிஜாதம், செய்யுள் 7.116",
    });
  });

  it("still says why when nothing in the rule can be named", () => {
    const trace = { ...HOLDS, condition: { kind: "not" }, values: { kind: "parts" }, of: [UNMET] };
    const rule = { ...gajakesari, trace: trace as typeof HOLDS };
    expect(highlight(rule, "en").reason).toBe("Every condition of this rule is met.");
  });
});

describe("RULE-003 the explanation of a rule", () => {
  it("follows what was seen in this chart", () => {
    const explanation = { ta: "விளக்கம்.", en: "The text links this with a good name." };
    expect(highlight({ ...gajakesari, explanation }, "en").reason).toBe(
      "Jupiter is in the 4th house from the Moon. The text links this with a good name.",
    );
    expect(highlight({ ...gajakesari, explanation }, "ta").reason).toBe(
      "சந்திரனுக்கு 4-ஆம் வீட்டில் குரு. விளக்கம்.",
    );
  });

  it("leaves out its first sentence, which says in general what was seen here", () => {
    const explanation = {
      ta: "குரு சந்திரனிலிருந்து 1, 4, 7, 10-ஆம் ராசிகளில் ஒன்றில் இருக்கிறார். நூல் இதை நற்பெயருடன் இணைக்கிறது.",
      en: "Jupiter stands in the 1st, 4th, 7th or 10th from the Moon. The text links this with a good name.",
    };
    const reasons = (language: Language) =>
      highlight({ ...gajakesari, explanation }, language).reason;
    expect(reasons("en")).toBe(
      "Jupiter is in the 4th house from the Moon. The text links this with a good name.",
    );
    expect(reasons("ta")).toBe("சந்திரனுக்கு 4-ஆம் வீட்டில் குரு. நூல் இதை நற்பெயருடன் இணைக்கிறது.");
  });
});

describe("RULE-006 a name that two texts use differently", () => {
  it("is shown with its text, in both languages", () => {
    const vesi = { ...gajakesari, name: { ta: "வேசி யோகம்", en: "Vesi Yoga" } };
    expect(highlight(vesi, "en").title).toBe("Vesi Yoga (Jataka Parijata)");
    expect(highlight(vesi, "ta").title).toBe("வேசி யோகம் (ஜாதக பாரிஜாதம்)");
  });
});

describe("RULE-003 a source in the words of each language", () => {
  const cited = (verse: string, language: Language) =>
    highlight({ ...gajakesari, source: { text: "Brihat Jataka", verse } }, language).source;

  it.each([
    ["274", "verse 274", "செய்யுள் 274"],
    ["33.1-13", "verses 33.1–13", "செய்யுட்கள் 33.1–13"],
    ["11.2, first half", "verse 11.2, first half", "செய்யுள் 11.2, முதல் பாதி"],
    ["15, second part", "verse 15, second part", "செய்யுள் 15, இரண்டாம் பகுதி"],
    ["7.2, note f", "verse 7.2, note", "செய்யுள் 7.2, அடிக்குறிப்பு"],
    ["page 17", "page 17", "பக்கம் 17"],
    ["pages 9-14", "pages 9–14", "பக்கங்கள் 9–14"],
  ])("%s", (verse, english, tamil) => {
    expect(cited(verse, "en")).toBe(`Brihat Jataka, ${english}`);
    expect(cited(verse, "ta")).toBe(`பிருகத் ஜாதகம், ${tamil}`);
  });

  it.each(["unknown", "to be confirmed", "", "7.116 first half", "page", "chapter 7"])(
    "refuses what it could not show in Tamil: %s",
    (verse) => {
      expect(() => cited(verse, "ta")).toThrow(RangeError);
    },
  );
});

describe("POS-004 asking about something the chart does not have", () => {
  const always: readonly [SkyFact] = [MOON_IN_ROHINI];
  const other: Strength = { ...gajakesari, id: "yoga.other", name: { ta: "வேறு", en: "Other" } };
  const unmet: RuleFinding = { ...gajakesari, trace: UNMET };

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
            const asked = { ...rule, trace: { ...rule.trace, holds } };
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
