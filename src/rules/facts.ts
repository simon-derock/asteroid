import type { Body } from "../ephemeris/sky.ts";
import { FULL_CIRCLE_MAS, type House, houseFrom, type Mas, type Sign } from "../units/angle.ts";
import {
  type Chart,
  type Condition,
  isLord,
  type Leaf,
  LIMB_VALUES,
  type Limb,
  LONGEST_MONTH,
  type LordOf,
  leavesOf,
  lordsIn,
  type PlainLeaf,
  type Point,
} from "./condition.ts";
import type { Owner } from "./owner.ts";
import { ASPECTS, dignitiesIn, SIGN_LORDS, sunLimitOf } from "./tables.ts";

/** Something about the sky that is a small whole number and stays the same for a while. */
export type Fact =
  | { readonly kind: "sign"; readonly body: Point; readonly chart: Chart }
  /** How near the Sun, as in `sunBandOf`. */
  | { readonly kind: "sunBand"; readonly body: Body }
  /** 1 while the body moves backward through the signs, otherwise 0. */
  | { readonly kind: "backward"; readonly body: Body }
  | { readonly kind: "limb"; readonly limb: Limb }
  /** The sign of the Moon at the owner's birth. It never changes. */
  | { readonly kind: "birthMoon" }
  | { readonly kind: "starCount" }
  | { readonly kind: "dayPart" }
  /** The day of this Tamil month, or 0 in the other months. */
  | { readonly kind: "tamilDay"; readonly month: number };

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
    test = isPlain(leaf) ? plainTest(leaf) : lordTest(leaf);
    made.set(leaf, test);
  }
  return test;
}

function plainTest(leaf: PlainLeaf): LeafTest {
  switch (leaf.kind) {
    case "inSign":
      return {
        facts: [{ kind: "sign", body: leaf.body, chart: leaf.chart }],
        valueOf: first,
        accepts: accepting(12, leaf.signs),
      };
    case "inHouse":
      return {
        facts: [leaf.from === "birthMoon" ? { kind: "birthMoon" } : d1(leaf.from), d1(leaf.body)],
        valueOf: (facts) => houseFrom(facts[0] as Sign, facts[1] as Sign),
        accepts: accepting(12, leaf.houses),
      };
    case "together":
      return {
        facts: leaf.bodies.map(d1),
        valueOf: allEqual,
        accepts: [false, new Set(leaf.bodies).size === leaf.bodies.length],
      };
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
    case "starCount":
      return { facts: [{ kind: "starCount" }], valueOf: first, accepts: accepting(27, leaf.oneOf) };
    case "dayPart":
      return { facts: [{ kind: "dayPart" }], valueOf: first, accepts: accepting(8, leaf.oneOf) };
    case "tamilDate":
      return {
        facts: [{ kind: "tamilDay", month: leaf.month }],
        valueOf: first,
        accepts: accepting(LONGEST_MONTH, leaf.days),
      };
  }
}

export function isPlain(leaf: Leaf): leaf is PlainLeaf {
  return lordsIn(leaf).length === 0;
}

export function lordOfHouse(house: House, lagnam: Sign): Body {
  return SIGN_LORDS.values[(lagnam + house - 2) % 12] as Body;
}

const resolved = new WeakMap<Leaf, readonly PlainLeaf[]>();

/** Puts the planets in the place of the lords, for one sign as the Lagnam. Made once per leaf. */
export function withPlanets(leaf: Leaf, lagnam: Sign): PlainLeaf {
  let bySign = resolved.get(leaf);
  if (bySign === undefined) {
    bySign = SIGN_LORDS.values.map((_, index) => replaceLords(leaf, (index + 1) as Sign));
    resolved.set(leaf, bySign);
  }
  return bySign[lagnam - 1] as PlainLeaf;
}

function replaceLords(leaf: Leaf, lagnam: Sign): PlainLeaf {
  const planet = <T>(body: T | LordOf): T | Body =>
    isLord(body) ? lordOfHouse(body.lordOf, lagnam) : (body as T);
  switch (leaf.kind) {
    case "together":
      return { ...leaf, bodies: leaf.bodies.map((body) => planet<Body>(body)) };
    case "aspects":
      return { ...leaf, from: planet<Body>(leaf.from), to: planet<Body | House>(leaf.to) };
    case "inSign":
      return { ...leaf, body: planet<Body | "lagnam">(leaf.body) };
    case "inHouse":
    case "ownsHouse":
    case "dignity":
    case "clearOfSun":
      return { ...leaf, body: planet<Body>(leaf.body) };
    default:
      return leaf;
  }
}

/** Looks up the Lagnam first, and then judges the leaf about the planets that rule for it. */
function lordTest(leaf: Leaf): LeafTest {
  const facts: Fact[] = [d1("lagnam")];
  const keys = facts.map((fact) => JSON.stringify(fact));
  const tests = SIGN_LORDS.values.map((_, index) => {
    const test = leafTest(withPlanets(leaf, (index + 1) as Sign));
    const places = test.facts.map((fact) => {
      const key = JSON.stringify(fact);
      if (!keys.includes(key)) {
        keys.push(key);
        facts.push(fact);
      }
      return keys.indexOf(key);
    });
    return { test, places, values: places.map(() => 0) };
  });
  // A sign or a house stays the number the condition is about. The rest differs by planet.
  const keepsValue = leaf.kind === "inSign" || leaf.kind === "inHouse";
  return {
    facts,
    valueOf: (given) => {
      const { test, places, values } = tests[(given[0] as number) - 1] as (typeof tests)[number];
      for (let i = 0; i < places.length; i++) {
        values[i] = given[places[i] as number] as number;
      }
      const value = test.valueOf(values);
      return keepsValue ? value : test.accepts[value] === true ? 1 : 0;
    },
    accepts: keepsValue ? (tests[0]?.test.accepts ?? []) : [false, true],
  };
}

function clearTest(body: Body): LeafTest {
  const band: Fact = { kind: "sunBand", body };
  const limit = sunLimitOf(body);
  // Nothing can hide the Sun from itself. Only a condition about a lord can ask.
  if (limit === undefined) return { facts: [], valueOf: () => 1, accepts: [false, true] };
  if (limit.forward === limit.backward) {
    return { facts: [band], valueOf: first, accepts: [false, false, true] };
  }
  return {
    facts: [band, { kind: "backward", body }],
    valueOf: (facts) => ((facts[0] as number) + (facts[1] as number) >= 2 ? 1 : 0),
    accepts: [false, true],
  };
}

/** The aspects that count for this condition. */
export function aspectsUsed(leaf: Extract<PlainLeaf, { kind: "aspects" }>): readonly House[] {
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

/** Facts that depend on the horizon: the Lagnam, and whatever is counted from sunrise. */
export function factNeedsPlace(fact: Fact): boolean {
  switch (fact.kind) {
    case "sign":
      return fact.body === "lagnam";
    case "limb":
      return fact.limb === "vaaram";
    default:
      return fact.kind === "dayPart" || fact.kind === "tamilDay";
  }
}

/** What a condition needs to know that a search does not have yet. */
export type MissingInput = "place" | "nakshatra" | "moonSign";

/** Ask this before judging or searching. With something missing, both would throw. */
export function missingInputs(
  condition: Condition,
  known: { readonly lagnamAt?: unknown; readonly owner?: Owner },
): readonly MissingInput[] {
  const kinds = leavesOf(condition).flatMap((leaf) => leafTest(leaf).facts.map(({ kind }) => kind));
  const missing: MissingInput[] = [];
  if (needsPlace(condition) && known.lagnamAt === undefined) missing.push("place");
  if (kinds.includes("starCount") && known.owner?.nakshatra === undefined) {
    missing.push("nakshatra");
  }
  if (kinds.includes("birthMoon") && known.owner?.moonSign === undefined) missing.push("moonSign");
  return missing;
}

/** Whether a condition can only be decided for a known place (SOLVE-005). */
export function needsPlace(condition: Condition): boolean {
  return leavesOf(condition).some((leaf) => leafTest(leaf).facts.some(factNeedsPlace));
}

function aspectTest(leaf: Extract<PlainLeaf, { kind: "aspects" }>): LeafTest {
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
