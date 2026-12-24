import type { Body } from "../ephemeris/sky.ts";
import type { House, Mas, Sign } from "../units/angle.ts";
import {
  type Condition,
  type Dignity,
  type Leaf,
  lordsIn,
  type PlainLeaf,
  partsOf,
} from "./condition.ts";
import {
  aspectsUsed,
  distanceFromSun,
  housesOwned,
  isPlain,
  leafTest,
  lordOfHouse,
  withPlanets,
} from "./facts.ts";
import { factAt, type Moment } from "./moment.ts";
import { dignitiesIn, signAfter, sunLimitOf } from "./tables.ts";

/** What a condition looked at. Enough to explain its result without calculating anything again. */
export type Values =
  | { readonly kind: "parts"; readonly holding: number; readonly needed: number }
  | { readonly kind: "inSign"; readonly longitude: Mas; readonly sign: Sign }
  | {
      readonly kind: "inHouse";
      readonly sign: Sign;
      readonly referenceSign: Sign;
      readonly house: House;
    }
  | {
      readonly kind: "together";
      readonly signs: readonly { readonly body: Body; readonly sign: Sign }[];
    }
  | {
      readonly kind: "aspects";
      readonly fromSign: Sign;
      readonly toSign: Sign;
      /** The house of the target, counted from the aspecting planet. */
      readonly house: House;
      /** The aspects that count here. */
      readonly aspects: readonly House[];
    }
  | { readonly kind: "ownsHouse"; readonly lagnamSign: Sign; readonly owned: readonly House[] }
  | { readonly kind: "dignity"; readonly sign: Sign; readonly dignities: readonly Dignity[] }
  | {
      readonly kind: "clearOfSun";
      readonly distance: number;
      /** The limit for the way it moves now. */
      readonly limit: number;
      readonly backward: boolean;
    }
  /** 0 when the limb has no value, such as a weekday where the Sun does not rise. */
  | { readonly kind: "panchangam"; readonly value: number }
  | { readonly kind: "starCount"; readonly count: number }
  /** 0 between sunset and sunrise. */
  | { readonly kind: "dayPart"; readonly part: number }
  /** 0 in the other months. */
  | { readonly kind: "tamilDate"; readonly day: number };

type TracedCondition = Exclude<Condition, Leaf> | PlainLeaf;

/** One condition, its result, the values used, and the same for every condition inside it. */
export interface Trace {
  /** With the planet in the place of every lord, so it says what was really looked at. */
  readonly condition: TracedCondition;
  /** The planets that stand for lords here, when the rule named any. */
  readonly lords?: readonly { readonly house: House; readonly planet: Body }[];
  readonly holds: boolean;
  readonly values: Values;
  readonly of: readonly Trace[];
}

/** Judges every part, even after the result is settled, so the trace is complete (RULE-002). */
export function evaluate(condition: Condition, moment: Moment): Trace {
  switch (condition.kind) {
    case "all":
    case "any":
    case "not":
    case "atLeast": {
      const of = partsOf(condition).map((part) => evaluate(part, moment));
      const holding = of.filter((part) => part.holds).length;
      const needed = neededParts(condition);
      const holds = condition.kind === "not" ? holding === 0 : holding >= needed;
      return { condition, holds, values: { kind: "parts", holding, needed }, of };
    }
    default:
      return judgeLeaf(condition, moment);
  }
}

function judgeLeaf(asked: Leaf, moment: Moment): Trace {
  if (isPlain(asked)) return judgePlain(asked, moment);
  const lagnam = moment.signIn("D1", moment.longitude("lagnam"));
  const lords = lordsIn(asked).map((house) => ({ house, planet: lordOfHouse(house, lagnam) }));
  return { ...judgePlain(withPlanets(asked, lagnam), moment), lords };
}

function judgePlain(condition: PlainLeaf, moment: Moment): Trace {
  const test = leafTest(condition);
  const facts = test.facts.map((fact) => factAt(fact, moment));
  const value = test.valueOf(facts);
  const holds = test.accepts[value] === true;
  return { condition, holds, values: valuesOf(condition, facts, value, moment), of: [] };
}

function neededParts(condition: Exclude<Condition, Leaf>): number {
  switch (condition.kind) {
    case "all":
      return condition.of.length;
    case "any":
      return 1;
    case "atLeast":
      return condition.count;
    case "not":
      return 0;
  }
}

/** `value` is the number the leaf was judged by, and `facts` is what it was made from. */
function valuesOf(
  leaf: PlainLeaf,
  facts: readonly number[],
  value: number,
  moment: Moment,
): Values {
  const signs = facts as readonly Sign[];
  const [one, two] = signs as readonly [Sign, Sign];
  switch (leaf.kind) {
    case "inSign":
      return { kind: "inSign", longitude: moment.longitude(leaf.body), sign: one };
    case "inHouse":
      return {
        kind: "inHouse",
        sign: two,
        referenceSign: one,
        house: value as House,
      };
    case "together":
      return {
        kind: "together",
        signs: leaf.bodies.map((body, index) => ({ body, sign: signs[index] as Sign })),
      };
    case "aspects":
      return {
        kind: "aspects",
        fromSign: one,
        toSign: signAfter(one, value - 1),
        house: value as House,
        aspects: aspectsUsed(leaf),
      };
    case "ownsHouse":
      return {
        kind: "ownsHouse",
        lagnamSign: one,
        owned: housesOwned(leaf.body, one),
      };
    case "dignity":
      return { kind: "dignity", sign: one, dignities: dignitiesIn(leaf.body, one) };
    case "clearOfSun": {
      const backward = moment.isBackward(leaf.body);
      return {
        kind: "clearOfSun",
        distance: distanceFromSun(moment.aheadOfSun(leaf.body)),
        limit: sunLimitOf(leaf.body)?.[backward ? "backward" : "forward"] ?? 0,
        backward,
      };
    }
    case "panchangam":
      return { kind: "panchangam", value };
    case "starCount":
      return { kind: "starCount", count: value };
    case "dayPart":
      return { kind: "dayPart", part: value };
    case "tamilDate":
      return { kind: "tamilDate", day: value };
  }
}
