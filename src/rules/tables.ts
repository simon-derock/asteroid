import type { Body } from "../ephemeris/sky.ts";
import { DEGREE_MAS, type House, house, houseFrom, type Sign, sign } from "../units/angle.ts";
import { type Condition, type Dignity, leavesOf } from "./condition.ts";

// Every table here waits for an astrologer's review (OPEN-1). The values are the commonly used
// ones, but no verse has been checked, so each source says "unknown". A changed value needs a
// new id, because results record the ids they used.

export interface ReviewTable<Values> {
  readonly id: string;
  readonly source: string;
  readonly review: "waiting" | { readonly approvedBy: string };
  readonly values: Values;
}

/** The planet that rules each sign, Mesham first. Rahu and Ketu rule none here. */
export const SIGN_LORDS: ReviewTable<readonly Body[]> = {
  id: "signLords.v1",
  source: "unknown",
  review: "waiting",
  values: [
    "mars",
    "venus",
    "mercury",
    "moon",
    "sun",
    "mercury",
    "venus",
    "mars",
    "jupiter",
    "saturn",
    "saturn",
    "jupiter",
  ],
};

/** The whole sign of exaltation. The opposite sign is the debilitation. */
export const EXALTATION: ReviewTable<Readonly<Partial<Record<Body, Sign>>>> = {
  id: "exaltation.v1",
  source: "unknown; traditions differ on Rahu and Ketu, so they have none here",
  review: "waiting",
  values: {
    sun: sign(1),
    moon: sign(2),
    mars: sign(10),
    mercury: sign(6),
    jupiter: sign(4),
    venus: sign(12),
    saturn: sign(7),
  },
};

/** Nearer to the Sun than this along the ecliptic, in degrees, is not clear of it. */
export const SUN_LIMIT_DEGREES: ReviewTable<Readonly<Partial<Record<Body, number>>>> = {
  id: "sunLimit.v1",
  source: "unknown; some texts use smaller limits for Mercury and Venus while they turn back",
  review: "waiting",
  values: { moon: 12, mars: 17, mercury: 14, jupiter: 11, venus: 10, saturn: 15 },
};

/** The houses each planet aspects, counted from its own sign. */
export const ASPECTS: ReviewTable<Readonly<Record<Body, readonly House[]>>> = {
  id: "aspects.v1",
  source: "unknown; some traditions give Rahu and Ketu more than the 7th",
  review: "waiting",
  values: {
    sun: [house(7)],
    moon: [house(7)],
    mars: [house(4), house(7), house(8)],
    mercury: [house(7)],
    jupiter: [house(5), house(7), house(9)],
    venus: [house(7)],
    saturn: [house(3), house(7), house(10)],
    rahu: [house(7)],
    ketu: [house(7)],
  },
};

export const TABLES = [SIGN_LORDS, EXALTATION, SUN_LIMIT_DEGREES, ASPECTS] as const;

/** Counts `steps` signs forward from `from`. */
export function signAfter(from: Sign, steps: number): Sign {
  return sign(((from - 1 + steps) % 12) + 1);
}

/** Empty for Rahu and Ketu. */
export function signsOwnedBy(body: Body): readonly Sign[] {
  return SIGN_LORDS.values.flatMap((lord, index) => (lord === body ? [sign(index + 1)] : []));
}

/** The dignities a body has in a sign. Empty when it has none. */
export function dignitiesIn(body: Body, where: Sign): readonly Dignity[] {
  const exalted = EXALTATION.values[body];
  const found: Dignity[] = [];
  if (exalted === where) found.push("exalted");
  if (SIGN_LORDS.values[where - 1] === body) found.push("own");
  if (exalted !== undefined && houseFrom(exalted, where) === 7) found.push("debilitated");
  return found;
}

/** Whole milliarcseconds, or undefined where no limit applies: the Sun, Rahu and Ketu. */
export function sunLimitOf(body: Body): number | undefined {
  const degrees = SUN_LIMIT_DEGREES.values[body];
  return degrees === undefined ? undefined : degrees * DEGREE_MAS;
}

/** The ids of the tables that decide a condition. Results record them. */
export function tablesUsed(condition: Condition): readonly string[] {
  const used = new Set<string>();
  for (const leaf of leavesOf(condition)) {
    if (leaf.kind === "aspects") used.add(ASPECTS.id);
    if (leaf.kind === "ownsHouse" || leaf.kind === "dignity") used.add(SIGN_LORDS.id);
    if (leaf.kind === "dignity") used.add(EXALTATION.id);
    if (leaf.kind === "clearOfSun") used.add(SUN_LIMIT_DEGREES.id);
  }
  return [...used].sort();
}
