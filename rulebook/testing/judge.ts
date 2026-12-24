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
type Planet = Exclude<Point, "lagnam">;
/** A planet by its name, or by a house it rules. */
export type Body = Planet | { lordOf: number };

export type Condition =
  | { kind: "all" | "any"; of: Condition[] }
  | { kind: "not"; of: Condition }
  | { kind: "atLeast"; count: number; of: Condition[] }
  | Leaf;
export type Leaf =
  | {
      kind: "inSign";
      body: Point | { lordOf: number };
      chart: "D1" | "D9" | "D10";
      signs: number[];
    }
  | {
      kind: "inHouse";
      body: Body;
      from: "lagnam" | "moon" | "sun" | "birthMoon";
      houses: number[];
    }
  | { kind: "together"; bodies: Body[] }
  | { kind: "aspects"; from: Body; to: Body | number; by?: number[] }
  | { kind: "ownsHouse"; body: Body; houses: number[] }
  | { kind: "dignity"; body: Body; oneOf: ("exalted" | "own" | "debilitated")[] }
  | { kind: "clearOfSun"; body: Body }
  | { kind: "panchangam"; limb: string; oneOf: number[] }
  | { kind: "starCount" | "dayPart"; oneOf: number[] }
  | { kind: "tamilDate"; month: number; days: number[] };
/** A leaf in which every body is named. */
type PlainLeaf = Plain<Leaf>;
type Plain<T> = T extends { lordOf: number }
  ? never
  : T extends (infer Item)[]
    ? Plain<Item>[]
    : T extends object
      ? { [Key in keyof T]: Plain<T[Key]> }
      : T;

export interface Example {
  holds: boolean;
  /** Whole milliarcseconds. */
  longitudes: Partial<Record<Point, number>>;
  limbs?: Record<string, number>;
  /** Planets that move backward. The rest move forward. */
  backward?: Planet[];
  /** The Moon at the owner's birth. */
  owner?: { nakshatra?: number; moonSign?: number };
  /** 1 to 8 by day, 0 by night. */
  dayPart?: number;
  tamilDate?: { month: number; day: number };
}

interface Inputs {
  points: Point[];
  limb?: string;
  other?: "dayPart" | "tamilDate";
}

const SIGN = 108_000_000;
export const CIRCLE = 12 * SIGN;
const DEGREE = SIGN / 30;

export function table<Values>(name: string, part = "values"): Values {
  const file = new URL(`../tables/${name}.json`, import.meta.url);
  return JSON.parse(readFileSync(file, "utf8"))[part] as Values;
}
const LORDS = table<string[]>("sign-lords");
const EXALTED = table<Record<string, { sign: number }>>("exaltation");
const ASPECTS = table<Record<string, number[]>>("aspects");
const LIMITS = table<Record<string, number>>("sun-limits");
const BACKWARD_LIMITS = table<Record<string, number>>("sun-limits", "whileRetrograde");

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

/** Puts the planets in the place of the lords, for the Lagnam of this example. */
export function withPlanets(leaf: Leaf, given: Example): PlainLeaf {
  const { lagnam } = given.longitudes;
  const text = JSON.stringify(leaf);
  if (!text.includes("lordOf")) return leaf as PlainLeaf;
  if (lagnam === undefined) throw new Error("no longitude for lagnam");
  return JSON.parse(text, (_, value) =>
    value?.lordOf === undefined
      ? value
      : LORDS[(Math.floor(lagnam / SIGN) + value.lordOf - 1) % 12],
  ) as PlainLeaf;
}

/** What of an example a leaf looks at. */
export function inputsOf(asked: Leaf, given: Example): Inputs {
  if (JSON.stringify(asked).includes("lordOf") && given.longitudes.lagnam === undefined) {
    return { points: ["lagnam"] };
  }
  const leaf = withPlanets(asked, given);
  const inputs = inputsOfPlain(leaf);
  return leaf === asked ? inputs : { ...inputs, points: ["lagnam", ...inputs.points] };
}

/** Whether an example gives everything a leaf looks at. */
export function isComplete(leaf: Leaf, given: Example): boolean {
  const { points, limb, other } = inputsOf(leaf, given);
  const { owner } = given;
  return (
    points.every((point) => given.longitudes[point] !== undefined) &&
    (limb === undefined || given.limbs?.[limb] !== undefined) &&
    (other === undefined || given[other] !== undefined) &&
    (leaf.kind !== "starCount" || owner?.nakshatra !== undefined) &&
    (leaf.kind !== "inHouse" || leaf.from !== "birthMoon" || owner?.moonSign !== undefined)
  );
}

function inputsOfPlain(leaf: PlainLeaf): Inputs {
  switch (leaf.kind) {
    case "inSign":
    case "dignity":
      return { points: [leaf.body] };
    case "inHouse":
      return { points: leaf.from === "birthMoon" ? [leaf.body] : [leaf.from, leaf.body] };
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
    case "starCount":
      return { points: [], limb: "nakshatra" };
    case "dayPart":
    case "tamilDate":
      return { points: [], other: leaf.kind };
  }
}

function leafHolds(asked: Leaf, given: Example): boolean {
  const leaf = withPlanets(asked, given);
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
    case "inHouse": {
      const from =
        leaf.from === "birthMoon"
          ? known(given.owner?.moonSign, "the birth sign")
          : signOf(leaf.from);
      return leaf.houses.includes(count(from, signOf(leaf.body)));
    }
    case "together":
      // One planet that rules both houses is not two planets together.
      if (new Set(leaf.bodies).size < leaf.bodies.length) return false;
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
      if (leaf.body === "sun") return true;
      const apart = Math.abs(longitude(leaf.body) - longitude("sun"));
      const smaller = given.backward?.includes(leaf.body) ? BACKWARD_LIMITS[leaf.body] : undefined;
      const limit = known(smaller ?? LIMITS[leaf.body], "the limit from the Sun");
      return Math.min(apart, CIRCLE - apart) >= limit * DEGREE;
    }
    case "panchangam":
      return leaf.oneOf.includes(known(given.limbs?.[leaf.limb], leaf.limb));
    case "starCount": {
      // Walks from the owner's star to the Moon's, counting both ends.
      const last = known(given.limbs?.nakshatra, "nakshatra");
      let star = known(given.owner?.nakshatra, "the birth star");
      let steps = 1;
      while (star !== last) {
        star = star === 27 ? 1 : star + 1;
        steps += 1;
      }
      return leaf.oneOf.includes(steps);
    }
    case "dayPart":
      return leaf.oneOf.includes(known(given.dayPart, "dayPart"));
    case "tamilDate": {
      const { month, day } = known(given.tamilDate, "tamilDate");
      return month === leaf.month && leaf.days.includes(day);
    }
  }
}

function known<T>(value: T | undefined, what: string): T {
  if (value === undefined) throw new Error(`no value for ${what}`);
  return value;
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
  const { points, limb, other } = inputsOf(leaf, example);
  const earlier: Example[] = points.map((point) => {
    const value = ((example.longitudes[point] ?? 0) - 1 + CIRCLE) % CIRCLE;
    return { ...example, longitudes: { ...example.longitudes, [point]: value } };
  });
  const value = limb === undefined ? undefined : example.limbs?.[limb];
  if (limb !== undefined && value !== undefined) {
    const before = value === 1 ? (LAST[limb] ?? 0) : value - 1;
    earlier.push({ ...example, limbs: { ...example.limbs, [limb]: before } });
  }
  if (other === "dayPart" && example.dayPart !== undefined) {
    // The night, 0, lies between the eighth part and the first.
    earlier.push({ ...example, dayPart: example.dayPart === 0 ? 8 : example.dayPart - 1 });
  }
  if (other === "tamilDate" && example.tamilDate !== undefined) {
    for (const tamilDate of dayBefore(example.tamilDate)) earlier.push({ ...example, tamilDate });
  }
  return (
    earlier
      // With another sign rising, the lord may be a planet that the example does not place.
      .filter((given) => isComplete(leaf, given))
      .filter((given) => leafHolds(leaf, given) !== now)
      .map(() => (now ? "start" : "end"))
  );
}

/** A Tamil month has 29 to 32 days, so the day before the 1st can be any of four dates. */
function dayBefore({
  month,
  day,
}: {
  month: number;
  day: number;
}): NonNullable<Example["tamilDate"]>[] {
  if (day > 1) return [{ month, day: day - 1 }];
  return [29, 30, 31, 32].map((last) => ({ month: month === 1 ? 12 : month - 1, day: last }));
}

export { LAST as LIMB_LAST };
