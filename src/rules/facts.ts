import type { Body } from "../ephemeris/sky.ts";
import { FULL_CIRCLE_MAS, type House, houseFrom, type Mas, type Sign } from "../units/angle.ts";
import {
  type Chart,
  type Condition,
  type Leaf,
  LIMB_VALUES,
  type Limb,
  leavesOf,
  type Point,
} from "./condition.ts";
import { ASPECTS, dignitiesIn, SIGN_LORDS, sunLimitOf } from "./tables.ts";

/** Something about the sky that is a small whole number and stays the same for a while. */
export type Fact =
  | { readonly kind: "sign"; readonly body: Point; readonly chart: Chart }
  /** How near the Sun, as in `sunBandOf`. */
  | { readonly kind: "sunBand"; readonly body: Body }
  /** 1 while the body moves backward through the signs, otherwise 0. */
  | { readonly kind: "backward"; readonly body: Body }
  | { readonly kind: "limb"; readonly limb: Limb };

/**
 * A leaf reduced to one number and the values of it that are accepted.
 * The evaluator and the solver both decide with this, so they cannot disagree (RULE-007).
 */
export interface LeafTest {
  readonly facts: readonly Fact[];
  /** The number the condition is about, such as a house. Takes the facts in the order above. */
  readonly valueOf: (facts: ArrayLike<number>) => number;
  /** Indexed by that number. */
  readonly accepts: readonly boolean[];
}

const first = (facts: ArrayLike<number>): number => facts[0] as number;
const d1 = (body: Point): Fact => ({ kind: "sign", body, chart: "D1" });

/** Judging many instants asks for the same leaf again and again, so its test is made once. */
const made = new WeakMap<Leaf, LeafTest>();

export function leafTest(leaf: Leaf): LeafTest {
  let test = made.get(leaf);
  if (test === undefined) {
    test = makeTest(leaf);
    made.set(leaf, test);
  }
  return test;
}

function makeTest(leaf: Leaf): LeafTest {
  switch (leaf.kind) {
    case "inSign":
      return {
        facts: [{ kind: "sign", body: leaf.body, chart: leaf.chart }],
        valueOf: first,
        accepts: accepting(12, leaf.signs),
      };
    case "inHouse":
      return {
        facts: [d1(leaf.from), d1(leaf.body)],
        valueOf: (facts) => houseFrom(facts[0] as Sign, facts[1] as Sign),
        accepts: accepting(12, leaf.houses),
      };
    case "together":
      return { facts: leaf.bodies.map(d1), valueOf: allEqual, accepts: [false, true] };
    case "aspects":
      return aspectTest(leaf);
    case "ownsHouse":
      return {
        facts: [d1("lagnam")],
        valueOf: first,
        accepts: signsWhere((lagnam) => housesOwned(leaf.body, lagnam).some(isIn(leaf.houses))),
      };
    case "dignity":
      return {
        facts: [d1(leaf.body)],
        valueOf: first,
        accepts: signsWhere((sign) => dignitiesIn(leaf.body, sign).some(isIn(leaf.oneOf))),
      };
    case "clearOfSun":
      return clearTest(leaf.body);
    case "panchangam":
      return {
        facts: [{ kind: "limb", limb: leaf.limb }],
        valueOf: first,
        accepts: accepting(LIMB_VALUES[leaf.limb], leaf.oneOf),
      };
  }
}

function clearTest(body: Body): LeafTest {
  const band: Fact = { kind: "sunBand", body };
  const limit = sunLimitOf(body);
  if (limit?.forward === limit?.backward) {
    return { facts: [band], valueOf: first, accepts: [false, false, true] };
  }
  return {
    facts: [band, { kind: "backward", body }],
    valueOf: (facts) => ((facts[0] as number) + (facts[1] as number) >= 2 ? 1 : 0),
    accepts: [false, true],
  };
}

/** The aspects that count for this condition. */
export function aspectsUsed(leaf: Extract<Leaf, { kind: "aspects" }>): readonly House[] {
  const all = ASPECTS.values[leaf.from];
  return leaf.by === undefined ? all : all.filter(isIn(leaf.by));
}

/** The houses, counted from this Lagnam, whose signs the body rules. */
export function housesOwned(body: Body, lagnam: Sign): readonly House[] {
  return SIGN_LORDS.values.flatMap((lord, index) =>
    lord === body ? [houseFrom(lagnam, (index + 1) as Sign)] : [],
  );
}

/**
 * 2 is clear of the Sun, 1 is clear only while the planet moves backward, and 0 is not clear.
 * `ahead` is how far the body is ahead of the Sun, going forward through the signs.
 */
export function sunBandOf(body: Body, ahead: Mas): 0 | 1 | 2 {
  const limit = sunLimitOf(body);
  const distance = distanceFromSun(ahead);
  if (limit === undefined || distance < limit.backward) return 0;
  return distance < limit.forward ? 1 : 2;
}

/** The shorter way round. */
export function distanceFromSun(ahead: Mas): number {
  return Math.min(ahead, FULL_CIRCLE_MAS - ahead);
}

/** The Lagnam and the weekday, which starts at sunrise, are the only facts that need a place. */
export function factNeedsPlace(fact: Fact): boolean {
  if (fact.kind === "limb") return fact.limb === "vaaram";
  return fact.body === "lagnam";
}

/** Whether a condition can only be decided for a known place (SOLVE-005). */
export function needsPlace(condition: Condition): boolean {
  return leavesOf(condition).some((leaf) => leafTest(leaf).facts.some(factNeedsPlace));
}

function aspectTest(leaf: Extract<Leaf, { kind: "aspects" }>): LeafTest {
  const accepts = accepting(12, aspectsUsed(leaf));
  if (typeof leaf.to !== "number") {
    return {
      facts: [d1(leaf.from), d1(leaf.to)],
      valueOf: (facts) => houseFrom(facts[0] as Sign, facts[1] as Sign),
      accepts,
    };
  }
  const stepsToHouse = leaf.to - 1;
  return {
    facts: [d1(leaf.from), d1("lagnam")],
    valueOf: (facts) => {
      const target = (((facts[1] as number) - 1 + stepsToHouse) % 12) + 1;
      return houseFrom(facts[0] as Sign, target as Sign);
    },
    accepts,
  };
}

function allEqual(facts: ArrayLike<number>): number {
  for (let i = 1; i < facts.length; i++) if (facts[i] !== facts[0]) return 0;
  return 1;
}

function accepting(last: number, values: readonly number[]): readonly boolean[] {
  return Array.from({ length: last + 1 }, (_, value) => values.includes(value));
}

function signsWhere(accepted: (sign: Sign) => boolean): readonly boolean[] {
  return Array.from({ length: 13 }, (_, value) => value > 0 && accepted(value as Sign));
}

function isIn<T>(list: readonly T[]): (value: unknown) => boolean {
  return (value) => list.some((item) => item === value);
}
