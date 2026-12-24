import { signOf, wrapMas } from "../units/angle.ts";
import {
  type Condition,
  type Leaf,
  LIMB_VALUES,
  type Limb,
  leavesOf,
  type Point,
} from "./condition.ts";
import { evaluate } from "./evaluate.ts";
import { type Fact, isPlain, leafTest, withPlanets } from "./facts.ts";
import { type MonthDay, momentOf, type SignIn } from "./moment.ts";
import type { Problem } from "./parse.ts";
import type { Example, Rule } from "./rule.ts";

/**
 * Runs a rule against its own examples (RULE-004). An empty list means they prove it:
 * every answer is right, one example matches, one does not, and for every leaf one example sits
 * on the first instant it holds and one on the first instant after it stops holding.
 */
export function checkExamples(rule: Rule, signIn: SignIn): readonly Problem[] {
  const problems: Problem[] = [];
  const complete: Example[] = [];
  rule.examples.forEach((example, index) => {
    const path = `examples[${index}]`;
    const missing = missingFrom(example, rule.when);
    for (const what of missing) problems.push({ path, message: `gives no value for ${what}` });
    if (missing.length > 0) return;
    complete.push(example);
    if (evaluate(rule.when, momentOf(example, signIn)).holds !== example.holds) {
      problems.push({ path, message: `the rule does not give ${example.holds}` });
    }
  });
  for (const holds of [true, false]) {
    if (rule.examples.some((example) => example.holds === holds)) continue;
    problems.push({ path: "examples", message: `none ${holds ? "matches" : "fails to match"}` });
  }
  leavesOf(rule.when).forEach((leaf, index) => {
    const borders = new Set(complete.flatMap((example) => bordersShown(leaf, example, signIn)));
    for (const border of ["start", "end"] as const) {
      if (borders.has(border)) continue;
      const message = `none is at the ${border} of condition ${index + 1} (${leaf.kind})`;
      problems.push({ path: "examples", message });
    }
  });
  return problems;
}

/** Steps back by the smallest amount, one input at a time, and sees whether the leaf changes. */
function bordersShown(leaf: Leaf, example: Example, signIn: SignIn): readonly ("start" | "end")[] {
  const judge = (given: Example): boolean => evaluate(leaf, momentOf(given, signIn)).holds;
  const now = judge(example);
  return leafTest(leaf)
    .facts.flatMap((fact) => justBefore(example, fact))
    .filter((earlier) => missingFrom(earlier, leaf).length === 0 && judge(earlier) !== now)
    .map(() => (now ? "start" : "end"));
}

function justBefore(example: Example, fact: Fact): readonly Example[] {
  const { longitudes, limbs, dayPart, tamilDate } = example;
  switch (fact.kind) {
    case "sign":
    case "sunBand":
      return pointsIn(fact).flatMap((point) => {
        const longitude = longitudes[point];
        if (longitude === undefined) return [];
        return { ...example, longitudes: { ...longitudes, [point]: wrapMas(longitude - 1) } };
      });
    case "limb":
      return limbBefore(example, fact.limb);
    case "starCount":
      return limbBefore(example, "nakshatra");
    case "dayPart":
      // The night, 0, comes before the first part and after the last.
      return dayPart === undefined ? [] : [{ ...example, dayPart: (dayPart + 8) % 9 }];
    case "tamilDay":
      return tamilDate === undefined
        ? []
        : datesBefore(tamilDate).map((date) => ({ ...example, tamilDate: date }));
    case "backward":
    case "birthMoon":
      return [];
  }

  function limbBefore(given: Example, limb: Limb): readonly Example[] {
    const value = limbs?.[limb];
    if (value === undefined) return [];
    const before = value === 1 ? LIMB_VALUES[limb] : value - 1;
    return [{ ...given, limbs: { ...limbs, [limb]: before } }];
  }
}

/** Tamil months have 29 to 32 days, so before the 1st there are four possible dates. */
function datesBefore({ month, day }: MonthDay): readonly MonthDay[] {
  if (day > 1) return [{ month, day: day - 1 }];
  const last = month === 1 ? 12 : month - 1;
  return [29, 30, 31, 32].map((length) => ({ month: last, day: length }));
}

function missingFrom(example: Example, condition: Condition): readonly string[] {
  const missing = new Set<string>();
  const need = (value: unknown, name: string): void => {
    if (value === undefined) missing.add(name);
  };
  for (const fact of leavesOf(condition).flatMap((leaf) => factsNeeded(leaf, example))) {
    for (const point of pointsIn(fact)) need(example.longitudes[point], point);
    if (fact.kind === "limb") need(example.limbs?.[fact.limb], fact.limb);
    if (fact.kind === "birthMoon") need(example.owner?.moonSign, "owner.moonSign");
    if (fact.kind === "starCount") {
      need(example.owner?.nakshatra, "owner.nakshatra");
      need(example.limbs?.nakshatra, "nakshatra");
    }
    if (fact.kind === "dayPart") need(example.dayPart, "dayPart");
    if (fact.kind === "tamilDay") need(example.tamilDate, "tamilDate");
  }
  return [...missing];
}

/** Only the planets that really are the lords have to be placed. */
function factsNeeded(leaf: Leaf, { longitudes: { lagnam } }: Example): readonly Fact[] {
  if (isPlain(leaf)) return leafTest(leaf).facts;
  const rising: Fact = { kind: "sign", body: "lagnam", chart: "D1" };
  if (lagnam === undefined) return [rising];
  return [rising, ...leafTest(withPlanets(leaf, signOf(lagnam))).facts];
}

function pointsIn(fact: Fact): readonly Point[] {
  if (fact.kind === "sign") return [fact.body];
  return fact.kind === "sunBand" ? [fact.body, "sun"] : [];
}
