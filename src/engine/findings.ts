import type { Finding } from "../present/index.ts";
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
 * What can be said about a whole window. A rule is left out when it, or a reason that would be
 * given for it, stops being true before the window ends (POS-003).
 */
export function findingsDuring(
  { rules }: Loaded,
  window: Interval,
  group: RuleGroup,
  sources: Sources,
): readonly Finding[] {
  const whole = windowsOf([window]);
  const lasts = (trace: Trace): boolean => {
    const [only] = windowsWhere(asSeen(trace), whole, sources);
    return only?.start === window.start && only.end === window.end;
  };
  return judgedAt(inGroup(rules, group, sources), sources, window.start)
    .filter(({ trace }) => trace.holds && lasts(trace))
    .map(asFinding);
}

interface Judged {
  readonly rule: ApprovedRule;
  readonly trace: Trace;
}

/** Without what a rule asks for, such as a Lagnam near the poles, it cannot be judged. */
function inGroup(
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
 * The condition with everything fixed that a reason names: where the rule allows four houses, only
 * the one that was seen. While it holds, the rule holds, and so does every reason given for it.
 */
function asSeen(trace: Trace): Condition {
  const { lords = [] } = trace;
  if (lords.length === 0) return partAsSeen(trace);
  const rules = lords.map(
    ({ house, planet }): Condition => ({ kind: "ownsHouse", body: planet, houses: [house] }),
  );
  return and(partAsSeen(trace), ...rules);
}

function partAsSeen({ condition, values, of }: Trace): Condition {
  switch (condition.kind) {
    case "all":
    case "any":
    case "atLeast":
      return { kind: "all", of: of.filter(({ holds }) => holds).map(asSeen) };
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
