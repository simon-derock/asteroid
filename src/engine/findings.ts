import type { Finding, JudgedCondition } from "../present/index.ts";
import {
  type ApprovedRule,
  type Condition,
  evaluate,
  missingInputs,
  momentAt,
  type Trace,
} from "../rules/index.ts";
import { type Sources, sourcesAt, windowsOf, windowsWhere } from "../solver/index.ts";
import type { Interval, UtcMs } from "../units/instant.ts";
import type { Loaded } from "./data.ts";
import type { Site } from "./site.ts";

/** Rules about the day of an opening say nothing about a birth or a board, and the other way round. */
export type RuleGroup = "yoga" | "opening";

/**
 * Every approved rule, judged at one instant. All of them are handed to the door of `src/present`,
 * which lets only strengths that hold go through (POS-001).
 */
export function findingsAt({ index, rules }: Loaded, site: Site, at: UtcMs): readonly Finding[] {
  const sources = sourcesAt(index, site);
  return judgedAt(inGroup(rules, "yoga", sources), sources, at).map(asFinding);
}

/**
 * What can be said about a whole window. A rule is left out when it stops holding before the end.
 * If it holds but one of its reasons does not last, such as the first of two nakshatras that it
 * allows, only the other reasons are given (POS-003).
 */
export function findingsDuring(
  { rules }: Loaded,
  window: Interval,
  group: RuleGroup,
  sources: Sources,
): readonly Finding[] {
  const lasts = lastsFor(window, sources);
  return judgedAt(inGroup(rules, group, sources), sources, window.start)
    .filter(({ rule, trace }) => trace.holds && lasts(rule.when))
    .map(({ rule, trace }) => ({ kind: "rule", ...rule, trace: withLasting(trace, lasts) }));
}

/** Every stretch of a longer time in which a rule holds, with what can be said about it. */
export function findingsWithin(
  { rules }: Loaded,
  during: Interval,
  group: RuleGroup,
  sources: Sources,
): readonly (Interval & { readonly value: Finding })[] {
  return inGroup(rules, group, sources).flatMap((rule) =>
    windowsWhere(rule.when, windowsOf([during]), sources).map((window) => {
      const trace = evaluate(rule.when, momentAt(sources, window.start));
      const said = withLasting(trace, lastsFor(window, sources));
      return { ...window, value: { kind: "rule", ...rule, trace: said } };
    }),
  );
}

/** Whether a condition holds from the start of a window to its end. */
function lastsFor(window: Interval, sources: Sources): (condition: Condition) => boolean {
  const whole = windowsOf([window]);
  return (condition) => {
    const [only] = windowsWhere(condition, whole, sources);
    return only?.start === window.start && only.end === window.end;
  };
}

/** The same trace, in which a leaf holds only if what was seen stays the same all the time. */
function withLasting(trace: Trace, lasts: (seen: Condition) => boolean): JudgedCondition {
  const part = (one: Trace): JudgedCondition => {
    if (one.of.length > 0) return { ...one, of: one.of.map(part) };
    return one.holds && lasts(asSeen(one)) ? one : { ...one, holds: false };
  };
  // The rule itself holds, also when it is a single leaf whose reason does not last.
  return {
    condition: { kind: "all" },
    values: { kind: "parts" },
    holds: trace.holds,
    of: [part(trace)],
  };
}

interface Judged {
  readonly rule: ApprovedRule;
  readonly trace: Trace;
}

/** Without what a rule asks for, such as a Lagnam near the poles, it cannot be judged. */
export function inGroup(
  rules: readonly ApprovedRule[],
  group: RuleGroup,
  sources: Sources,
): readonly ApprovedRule[] {
  return rules.filter(
    ({ id, when }) => id.startsWith(`${group}.`) && missingInputs(when, sources).length === 0,
  );
}

function judgedAt(rules: readonly ApprovedRule[], sources: Sources, at: UtcMs): readonly Judged[] {
  if (rules.length === 0) return [];
  const moment = momentAt(sources, at);
  return rules.map((rule) => ({ rule, trace: evaluate(rule.when, moment) }));
}

const asFinding = ({ rule, trace }: Judged): Finding => ({ kind: "rule", ...rule, trace });

/**
 * A leaf with everything fixed that its reason names: where it allows four houses, only the one
 * that was seen, and the planets that were lords. While it holds, the reason is true.
 */
function asSeen(trace: Trace): Condition {
  const rules = (trace.lords ?? []).map(
    ({ house, planet }): Condition => ({ kind: "ownsHouse", body: planet, houses: [house] }),
  );
  return and(valueAsSeen(trace), ...rules);
}

function valueAsSeen({ condition, values }: Trace): Condition {
  switch (condition.kind) {
    case "all":
    case "any":
    case "atLeast":
    case "not":
    case "clearOfSun":
    case "aspects":
      return condition;
    case "inSign":
      return values.kind === "inSign" ? { ...condition, signs: [values.sign] } : condition;
    case "inHouse":
      return values.kind === "inHouse" ? { ...condition, houses: [values.house] } : condition;
    // A part of the day is never named, so the whole condition may stay as it is.
    case "dayPart":
      return condition;
    case "starCount":
      return values.kind === "starCount" ? { ...condition, oneOf: [values.count] } : condition;
    case "tamilDate":
      return values.kind === "tamilDate" ? { ...condition, days: [values.day] } : condition;
    case "panchangam":
      return values.kind === "panchangam" ? { ...condition, oneOf: [values.value] } : condition;
    case "together": {
      const [first] = values.kind === "together" ? values.signs : [];
      return first === undefined ? condition : and(condition, inD1(first.body, first.sign));
    }
    case "dignity":
      return values.kind === "dignity"
        ? and(condition, inD1(condition.body, values.sign))
        : condition;
    case "ownsHouse":
      return values.kind === "ownsHouse"
        ? and(condition, inD1("lagnam", values.lagnamSign))
        : condition;
  }
}

type InSign = Extract<Condition, { kind: "inSign" }>;

const and = (...of: readonly Condition[]): Condition => ({ kind: "all", of });

const inD1 = (body: InSign["body"], sign: InSign["signs"][number]): Condition => ({
  kind: "inSign",
  body,
  chart: "D1",
  signs: [sign],
});
