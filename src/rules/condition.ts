import { BODIES, type Body } from "../ephemeris/sky.ts";
import type { House, Sign } from "../units/angle.ts";

// The rule language of SPEC.md section 8. Rules, boards and searches all use it (RULE-001).

/** The only charts a condition may name (VARGA-002). */
export const CHARTS = ["D1", "D9", "D10"] as const;
export type Chart = (typeof CHARTS)[number];

export const POINTS = ["lagnam", ...BODIES] as const;
/** Anything with a sign. The Lagnam is the point that rises, so it needs a place. */
export type Point = (typeof POINTS)[number];

export const REFERENCES = ["lagnam", "moon", "sun"] as const satisfies readonly Point[];
/** Where houses are counted from. The reference itself is in house 1. */
export type Reference = (typeof REFERENCES)[number];

/** Judged by D1 sign alone. A sign can be both, as Kanni is for Mercury. */
export const DIGNITIES = ["exalted", "own", "debilitated"] as const;
export type Dignity = (typeof DIGNITIES)[number];

/** How many values each limb has. They are numbered from 1; vaaram 1 is Sunday. */
export const LIMB_VALUES = { vaaram: 7, tithi: 30, nakshatra: 27, yoga: 27, karana: 60 } as const;
export type Limb = keyof typeof LIMB_VALUES;
export const LIMBS = Object.keys(LIMB_VALUES) as readonly Limb[];

export type Condition =
  | { readonly kind: "all" | "any"; readonly of: readonly Condition[] }
  | { readonly kind: "not"; readonly of: Condition }
  | { readonly kind: "atLeast"; readonly count: number; readonly of: readonly Condition[] }
  | Leaf;

/** A condition that looks at the sky itself. */
export type Leaf =
  | {
      readonly kind: "inSign";
      readonly body: Point;
      readonly chart: Chart;
      readonly signs: readonly Sign[];
    }
  | {
      readonly kind: "inHouse";
      readonly body: Body;
      readonly from: Reference;
      readonly houses: readonly House[];
    }
  /** All in one D1 sign. */
  | { readonly kind: "together"; readonly bodies: readonly Body[] }
  | {
      readonly kind: "aspects";
      readonly from: Body;
      /** A house is counted from the Lagnam. */
      readonly to: Body | House;
      /** Only these aspects count. Without it, every aspect of the planet does. */
      readonly by?: readonly House[];
    }
  /** Rules the sign that is one of these houses from the Lagnam. */
  | { readonly kind: "ownsHouse"; readonly body: Body; readonly houses: readonly House[] }
  | { readonly kind: "dignity"; readonly body: Body; readonly oneOf: readonly Dignity[] }
  /** Far enough from the Sun not to be hidden by it. */
  | { readonly kind: "clearOfSun"; readonly body: Body }
  | { readonly kind: "panchangam"; readonly limb: Limb; readonly oneOf: readonly number[] };

/** The conditions directly inside this one. */
export function partsOf(condition: Condition): readonly Condition[] {
  switch (condition.kind) {
    case "all":
    case "any":
    case "atLeast":
      return condition.of;
    case "not":
      return [condition.of];
    default:
      return [];
  }
}

/** Every leaf, from left to right. */
export function leavesOf(condition: Condition): readonly Leaf[] {
  switch (condition.kind) {
    case "all":
    case "any":
    case "atLeast":
      return condition.of.flatMap(leavesOf);
    case "not":
      return leavesOf(condition.of);
    default:
      return [condition];
  }
}
