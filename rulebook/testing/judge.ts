import { readFileSync } from "node:fs";

// A second, simple reading of SPEC.md section 8 that shares no code with src/rules. It judges the
// examples with the sourced tables, so a mistake in either reading shows up as a disagreement.

export const POINTS = [
  "lagnam",
  "sun",
  "moon",
  "mars",
  "mercury",
  "jupiter",
  "venus",
  "saturn",
  "rahu",
  "ketu",
] as const;
export type Point = (typeof POINTS)[number];
type Body = Exclude<Point, "lagnam">;

export type Condition =
  | { kind: "all" | "any"; of: Condition[] }
  | { kind: "not"; of: Condition }
  | { kind: "atLeast"; count: number; of: Condition[] }
  | Leaf;
export type Leaf =
  | { kind: "inSign"; body: Point; chart: "D1" | "D9" | "D10"; signs: number[] }
  | { kind: "inHouse"; body: Body; from: "lagnam" | "moon" | "sun"; houses: number[] }
  | { kind: "together"; bodies: Body[] }
  | { kind: "aspects"; from: Body; to: Body | number; by?: number[] }
  | { kind: "ownsHouse"; body: Body; houses: number[] }
  | { kind: "dignity"; body: Body; oneOf: ("exalted" | "own" | "debilitated")[] }
  | { kind: "clearOfSun"; body: Body }
  | { kind: "panchangam"; limb: string; oneOf: number[] };

export interface Example {
  holds: boolean;
  /** Whole milliarcseconds. */
  longitudes: Partial<Record<Point, number>>;
  limbs?: Record<string, number>;
}

const SIGN = 108_000_000;
export const CIRCLE = 12 * SIGN;
const DEGREE = SIGN / 30;

export function table<Values>(name: string): Values {
  const file = new URL(`../tables/${name}.json`, import.meta.url);
  return JSON.parse(readFileSync(file, "utf8")).values as Values;
}
const LORDS = table<string[]>("sign-lords");
const EXALTED = table<Record<string, { sign: number }>>("exaltation");
const ASPECTS = table<Record<string, number[]>>("aspects");
const LIMITS = table<Record<string, number>>("sun-limits");

export function holds(condition: Condition, given: Example): boolean {
  switch (condition.kind) {
    case "all":
      return condition.of.every((part) => holds(part, given));
    case "any":
      return condition.of.some((part) => holds(part, given));
    case "not":
      return !holds(condition.of, given);
    case "atLeast":
      return condition.of.filter((part) => holds(part, given)).length >= condition.count;
    default:
      return leafHolds(condition, given);
  }
}

export function leavesOf(condition: Condition): Leaf[] {
  if (condition.kind === "not") return leavesOf(condition.of);
  return "of" in condition ? condition.of.flatMap(leavesOf) : [condition];
}

/** The longitudes and limbs a leaf looks at. */
export function inputsOf(leaf: Leaf): { points: Point[]; limb?: string } {
  switch (leaf.kind) {
    case "inSign":
    case "dignity":
      return { points: [leaf.body] };
    case "inHouse":
      return { points: [leaf.from, leaf.body] };
    case "together":
      return { points: leaf.bodies };
    case "aspects":
      return { points: [leaf.from, typeof leaf.to === "number" ? "lagnam" : leaf.to] };
    case "ownsHouse":
      return { points: ["lagnam"] };
    case "clearOfSun":
      return { points: [leaf.body, "sun"] };
    case "panchangam":
      return { points: [], limb: leaf.limb };
  }
}

function leafHolds(leaf: Leaf, given: Example): boolean {
  const longitude = (point: Point): number => {
    const value = given.longitudes[point];
    if (value === undefined) throw new Error(`no longitude for ${point}`);
    return value;
  };
  const signOf = (point: Point): number => Math.floor(longitude(point) / SIGN) + 1;
  switch (leaf.kind) {
    case "inSign":
      if (leaf.chart !== "D1") throw new Error("no rule here uses D9 or D10 yet");
      return leaf.signs.includes(signOf(leaf.body));
    case "inHouse":
      return leaf.houses.includes(count(signOf(leaf.from), signOf(leaf.body)));
    case "together":
      return new Set(leaf.bodies.map(signOf)).size === 1;
    case "aspects": {
      const target =
        typeof leaf.to === "number"
          ? ((signOf("lagnam") - 1 + leaf.to - 1) % 12) + 1
          : signOf(leaf.to);
      const step = count(signOf(leaf.from), target);
      return (ASPECTS[leaf.from] ?? []).includes(step) && (leaf.by?.includes(step) ?? true);
    }
    case "ownsHouse":
      return LORDS.some(
        (lord, index) =>
          lord === leaf.body && leaf.houses.includes(count(signOf("lagnam"), index + 1)),
      );
    case "dignity": {
      const sign = signOf(leaf.body);
      const top = EXALTED[leaf.body]?.sign ?? 0;
      return leaf.oneOf.some((dignity) => {
        if (dignity === "own") return LORDS[sign - 1] === leaf.body;
        return count(top, sign) === (dignity === "exalted" ? 1 : 7);
      });
    }
    case "clearOfSun": {
      const apart = Math.abs(longitude(leaf.body) - longitude("sun"));
      return Math.min(apart, CIRCLE - apart) >= (LIMITS[leaf.body] ?? Number.NaN) * DEGREE;
    }
    case "panchangam": {
      const value = given.limbs?.[leaf.limb];
      if (value === undefined) throw new Error(`no value for ${leaf.limb}`);
      return leaf.oneOf.includes(value);
    }
  }
}

/** 1 for the same sign, 2 for the next one, and so on. */
function count(from: number, to: number): number {
  return ((to - from + 12) % 12) + 1;
}

const LAST: Record<string, number> = { vaaram: 7, tithi: 30, nakshatra: 27, yoga: 27, karana: 60 };

/**
 * Which borders of a leaf an example sits on. It is at the start when the leaf holds here but not
 * one smallest step earlier in some input, and at the end when it is the other way round.
 */
export function bordersOf(leaf: Leaf, example: Example): ("start" | "end")[] {
  const now = leafHolds(leaf, example);
  const { points, limb } = inputsOf(leaf);
  const earlier: Example[] = points.map((point) => {
    const value = ((example.longitudes[point] ?? 0) - 1 + CIRCLE) % CIRCLE;
    return { ...example, longitudes: { ...example.longitudes, [point]: value } };
  });
  const value = limb === undefined ? undefined : example.limbs?.[limb];
  if (limb !== undefined && value !== undefined) {
    const before = value === 1 ? (LAST[limb] ?? 0) : value - 1;
    earlier.push({ ...example, limbs: { ...example.limbs, [limb]: before } });
  }
  return earlier
    .filter((given) => leafHolds(leaf, given) !== now)
    .map(() => (now ? "start" : "end"));
}

export { LAST as LIMB_LAST };
