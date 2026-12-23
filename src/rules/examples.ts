import type { Body } from "../ephemeris/sky.ts";
import { wrapMas } from "../units/angle.ts";
import { type Condition, type Leaf, LIMB_VALUES, leavesOf } from "./condition.ts";
import { evaluate } from "./evaluate.ts";
import { type Fact, leafTest } from "./facts.ts";
import { momentOf, type SignIn } from "./moment.ts";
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
    .filter((earlier) => judge(earlier) !== now)
    .map(() => (now ? "start" : "end"));
}

function justBefore(example: Example, fact: Fact): readonly Example[] {
  const { longitudes, lagnam, limbs } = example;
  switch (fact.kind) {
    case "sign":
    case "clearOfSun":
      return bodiesIn(fact).flatMap((body) => {
        const longitude = longitudes[body];
        if (longitude === undefined) return [];
        return { ...example, longitudes: { ...longitudes, [body]: wrapMas(longitude - 1) } };
      });
    case "lagnam":
      return lagnam === undefined ? [] : [{ ...example, lagnam: wrapMas(lagnam - 1) }];
    case "limb": {
      const value = limbs?.[fact.limb];
      if (value === undefined) return [];
      const before = value === 1 ? LIMB_VALUES[fact.limb] : value - 1;
      return [{ ...example, limbs: { ...limbs, [fact.limb]: before } }];
    }
  }
}

function missingFrom(example: Example, condition: Condition): readonly string[] {
  const missing = new Set<string>();
  for (const fact of leavesOf(condition).flatMap((leaf) => leafTest(leaf).facts)) {
    for (const body of bodiesIn(fact)) {
      if (example.longitudes[body] === undefined) missing.add(body);
    }
    if (fact.kind === "lagnam" && example.lagnam === undefined) missing.add("lagnam");
    if (fact.kind === "limb" && example.limbs?.[fact.limb] === undefined) missing.add(fact.limb);
  }
  return [...missing];
}

function bodiesIn(fact: Fact): readonly Body[] {
  if (fact.kind === "sign") return [fact.body];
  return fact.kind === "clearOfSun" ? [fact.body, "sun"] : [];
}
