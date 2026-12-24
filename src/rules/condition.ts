import { BODIES, type Body } from "../ephemeris/sky.ts";
import type { House, Sign } from "../units/angle.ts";

// The rule language of SPEC.md section 8. Rules, boards and searches all use it (RULE-001).

/** The only charts a condition may name (VARGA-002). */
export const CHARTS = ["D1", "D9", "D10"] as const;
export type Chart = (typeof CHARTS)[number];

export const POINTS = ["lagnam", ...BODIES] as const;
/** Anything with a sign. The Lagnam is the point that rises, so it needs a place. */
export type Point = (typeof POINTS)[number];

/** `birthMoon` is the sign the Moon was in at the owner's birth. */
export const REFERENCES = ["lagnam", "moon", "sun", "birthMoon"] as const;
/** Where houses are counted from. The reference itself is in house 1. */
export type Reference = (typeof REFERENCES)[number];

/** Judged by D1 sign alone. A sign can be both, as Kanni is for Mercury. */
export const DIGNITIES = ["exalted", "own", "debilitated"] as const;
export type Dignity = (typeof DIGNITIES)[number];

/** How many values each limb has. They are numbered from 1; vaaram 1 is Sunday. */
export const LIMB_VALUES = { vaaram: 7, tithi: 30, nakshatra: 27, yoga: 27, karana: 60 } as const;
export type Limb = keyof typeof LIMB_VALUES;
export const LIMBS = Object.keys(LIMB_VALUES) as readonly Limb[];

/** Names a planet by a house it rules, counted from the Lagnam. */
export interface LordOf {
  readonly lordOf: House;
}

export function isLord(body: unknown): body is LordOf {
  return typeof body === "object" && body !== null && "lordOf" in body;
}

export type Condition =
  | { readonly kind: "all" | "any"; readonly of: readonly Condition[] }
  | { readonly kind: "not"; readonly of: Condition }
  | { readonly kind: "atLeast"; readonly count: number; readonly of: readonly Condition[] }
  | Leaf;

/** A condition that looks at the sky itself. It may name a planet by the house it rules. */
export type Leaf = LeafAbout<Body | LordOf>;
/** The same once every lord is known. */
export type PlainLeaf = LeafAbout<Body>;

type LeafAbout<Named> =
  | {
      readonly kind: "inSign";
      readonly body: Named | "lagnam";
      readonly chart: Chart;
      readonly signs: readonly Sign[];
    }
  | {
      readonly kind: "inHouse";
      readonly body: Named;
      readonly from: Reference;
      readonly houses: readonly House[];
    }
  /** Different planets, all in one D1 sign. A planet that rules both houses is not enough. */
  | { readonly kind: "together"; readonly bodies: readonly Named[] }
  | {
      readonly kind: "aspects";
      readonly from: Named;
      /** A house is counted from the Lagnam. */
      readonly to: Named | House;
      /** Only these aspects count. Without it, every aspect of the planet does. */
      readonly by?: readonly House[];
    }
  /** Rules the sign that is one of these houses from the Lagnam. */
  | { readonly kind: "ownsHouse"; readonly body: Named; readonly houses: readonly House[] }
  | { readonly kind: "dignity"; readonly body: Named; readonly oneOf: readonly Dignity[] }
  /** Far enough from the Sun not to be hidden by it. The Sun as a lord always is. */
  | { readonly kind: "clearOfSun"; readonly body: Named }
  | { readonly kind: "panchangam"; readonly limb: Limb; readonly oneOf: readonly number[] }
  /** Nakshatras from the owner's, which is 1, to the Moon's: 1 to 27. */
  | { readonly kind: "starCount"; readonly oneOf: readonly number[] }
  /** Eighths of the time from sunrise to sunset, 1 to 8. For the engine only (POS-008). */
  | { readonly kind: "dayPart"; readonly oneOf: readonly number[] }
  /** Days of one Tamil month; 1 is Chithirai. */
  | { readonly kind: "tamilDate"; readonly month: number; readonly days: readonly number[] };

/** No Tamil month is longer. */
export const LONGEST_MONTH = 32;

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

/** The houses whose lords a leaf names, in its own order. */
export function lordsIn(leaf: Leaf): readonly House[] {
  const named: readonly unknown[] =
    leaf.kind === "together"
      ? leaf.bodies
      : leaf.kind === "aspects"
        ? [leaf.from, leaf.to]
        : "body" in leaf
          ? [leaf.body]
          : [];
  return named.filter(isLord).map(({ lordOf }) => lordOf);
}
