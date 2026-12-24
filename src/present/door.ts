// The only way from the engine to the interface (POS-001). Everything the engine found may come
// in. Only strengths that are really there, and practical limits in neutral words, go out.
import type { Bilingual } from "./bilingual.ts";
import type { Highlight, Language, PlainFact } from "./contract.ts";
import type { PracticalLimit } from "./phrasebook.ts";
import { phrasesIn } from "./phrases.ts";
import type { SkyFact, WithheldFact } from "./sky-facts.ts";
import { sourceTitle } from "./terms.ts";

/** One condition of a rule, as it was judged. */
export interface JudgedFact {
  readonly holds: boolean;
  readonly fact: SkyFact | WithheldFact;
}

/** A rule of `src/rules` with its result. The field names are those of the rule file. */
export interface RuleFinding {
  readonly kind: "rule";
  readonly id: string;
  readonly name: Bilingual;
  readonly source: { readonly text: string; readonly verse: string };
  readonly status: "draft" | "approved";
  readonly effect: "supports" | "weakens" | "neutral";
  readonly holds: boolean;
  readonly facts: readonly JudgedFact[];
}

export interface LimitFinding {
  readonly kind: "limit";
  readonly limit: PracticalLimit;
}

/** Everything the engine may report. */
export type Finding = RuleFinding | LimitFinding;

/** A finding that may be shown: approved, supportive, and really there (POS-003, RULE-005). */
export interface Strength extends RuleFinding {
  readonly status: "approved";
  readonly effect: "supports";
  readonly holds: true;
}

export interface Shown {
  readonly highlights: readonly Highlight[];
  readonly facts: readonly PlainFact[];
}

export function letThrough(findings: readonly Finding[], language: Language): Shown {
  const highlights: Highlight[] = [];
  const facts: PlainFact[] = [];
  for (const finding of findings) {
    if (finding.kind === "limit") facts.push(plainFact(finding.limit, language));
    else if (isStrength(finding)) highlights.push(highlight(finding, language));
  }
  return { highlights, facts };
}

function isStrength(finding: RuleFinding): finding is Strength {
  return finding.status === "approved" && finding.effect === "supports" && finding.holds === true;
}

/** Takes nothing but a strength, so passing any other finding does not compile (POS-002). */
export function highlight(strength: Strength, language: Language): Highlight {
  const phrases = phrasesIn(language);
  const reasons = strength.facts.flatMap(({ holds, fact }) =>
    holds && mayBeShown(fact) ? [phrases.fact(fact)] : [],
  );
  return {
    id: strength.id,
    title: strength.name[language],
    // A rule made only of "not" conditions has nothing to name, but it still holds.
    reason: reasons.length > 0 ? phrases.reason(reasons) : phrases.everyConditionMet(),
    source: phrases.source(sourceTitle(strength.source.text)[language], strength.source.verse),
  };
}

function mayBeShown(fact: SkyFact | WithheldFact): fact is SkyFact {
  return !(fact.kind === "dignity" && fact.dignity === "debilitated");
}

export function plainFact(limit: PracticalLimit, language: Language): PlainFact {
  return { id: limit.kind, text: phrasesIn(language).limit(limit) };
}

export interface Answer {
  readonly text: string;
  readonly highlights: readonly Highlight[];
}

/**
 * Answers "does this chart have …?" (POS-004). `always` holds facts that every chart has, such as
 * the Moon's nakshatra, for a chart without a strength to name.
 *
 * A question about something that weakens gets one and the same answer whether it is there or not.
 * Otherwise a missing "no" would give the finding away.
 */
export function answerAbout(
  asked: RuleFinding,
  findings: readonly Finding[],
  always: readonly [SkyFact, ...SkyFact[]],
  language: Language,
): Answer {
  const phrases = phrasesIn(language);
  if (isStrength(asked)) {
    return {
      text: phrases.inThisChart(asked.name[language]),
      highlights: [highlight(asked, language)],
    };
  }
  const { highlights } = letThrough(findings, language);
  const mayBeNamed = asked.status === "approved" && asked.effect === "supports";
  const first = mayBeNamed
    ? phrases.notInThisChart(asked.name[language])
    : phrases.supportiveOnly();
  const then =
    highlights.length > 0
      ? phrases.thisChartHas()
      : phrases.thisChartShows(always.map((fact) => phrases.fact(fact)));
  return { text: `${first} ${then}`, highlights };
}
