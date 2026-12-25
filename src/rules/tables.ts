import type { Body } from "../ephemeris/sky.ts";
import { DEGREE_MAS, type House, house, houseFrom, type Sign, sign } from "../units/angle.ts";
import { type Condition, type Dignity, leavesOf, lordsIn } from "./condition.ts";

// Every table here waits for an astrologer's review (OPEN-1). Texts, verses, links to the scanned
// pages and open doubts are in rulebook/tables/. A changed value needs a new id once a release
// has recorded the old one.

export interface ReviewTable<Values> {
  readonly id: string;
  readonly source: string;
  readonly review: "waiting" | { readonly approvedBy: string };
  readonly values: Values;
}

/** The planet that rules each sign, Mesham first. Rahu and Ketu rule none here. */
export const SIGN_LORDS: ReviewTable<readonly Body[]> = {
  id: "signLords.v1",
  source: "Brihat Jataka 1.6",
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
  source: "Brihat Jataka 1.13. It names no sign for Rahu and Ketu, so they have none",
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

export interface SunLimit {
  readonly forward: number;
  /** While the planet moves backward. */
  readonly backward: number;
}
const always = (degrees: number): SunLimit => ({ forward: degrees, backward: degrees });

/** Nearer to the Sun than this along the ecliptic, in degrees, is not clear of it. */
export const SUN_LIMIT_DEGREES: ReviewTable<Readonly<Partial<Record<Body, SunLimit>>>> = {
  id: "sunLimit.v1",
  source: "Brihat Jataka 7.2, translator's note on page 62",
  review: "waiting",
  values: {
    moon: always(12),
    mars: always(17),
    mercury: { forward: 14, backward: 12 },
    jupiter: always(11),
    venus: { forward: 10, backward: 8 },
    saturn: always(15),
  },
};

/** The houses each planet aspects, counted from its own sign. */
export const ASPECTS: ReviewTable<Readonly<Record<Body, readonly House[]>>> = {
  id: "aspects.v1",
  source: "Brihat Jataka 2.13, full aspects only. For Rahu and Ketu: unknown",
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

/** The seven planets that give and receive points. Rahu and Ketu take no part. */
export const COUNTED = ["sun", "moon", "mars", "mercury", "jupiter", "venus", "saturn"] as const;
export type Counted = (typeof COUNTED)[number];

const places = (...numbers: readonly number[]): readonly House[] => numbers.map(house);

/** For each planet, the houses that give it a point, counted from every planet and the Lagnam. */
export const BENEFIC_PLACES: ReviewTable<
  Readonly<Record<Counted, Readonly<Record<Counted | "lagnam", readonly House[]>>>>
> = {
  id: "beneficPlaces.v1",
  source: "Brihat Jataka 9.1-7",
  review: "waiting",
  values: {
    sun: {
      sun: places(1, 2, 4, 7, 8, 9, 10, 11),
      moon: places(3, 6, 10, 11),
      mars: places(1, 2, 4, 7, 8, 9, 10, 11),
      mercury: places(3, 5, 6, 9, 10, 11, 12),
      jupiter: places(5, 6, 9, 11),
      venus: places(6, 7, 12),
      saturn: places(1, 2, 4, 7, 8, 9, 10, 11),
      lagnam: places(3, 4, 6, 10, 11, 12),
    },
    moon: {
      sun: places(3, 6, 7, 8, 10, 11),
      moon: places(1, 3, 6, 7, 10, 11),
      mars: places(2, 3, 5, 6, 9, 10, 11),
      mercury: places(1, 3, 4, 5, 7, 8, 10, 11),
      jupiter: places(1, 4, 7, 8, 10, 11, 12),
      venus: places(3, 4, 5, 7, 9, 10, 11),
      saturn: places(3, 5, 6, 11),
      lagnam: places(3, 6, 10, 11),
    },
    mars: {
      sun: places(3, 5, 6, 10, 11),
      moon: places(3, 6, 11),
      mars: places(1, 2, 4, 7, 8, 10, 11),
      mercury: places(3, 5, 6, 11),
      jupiter: places(6, 10, 11, 12),
      venus: places(6, 8, 11, 12),
      saturn: places(1, 4, 7, 8, 9, 10, 11),
      lagnam: places(1, 3, 6, 10, 11),
    },
    mercury: {
      sun: places(5, 6, 9, 11, 12),
      moon: places(2, 4, 6, 8, 10, 11),
      mars: places(1, 2, 4, 7, 8, 9, 10, 11),
      mercury: places(1, 3, 5, 6, 9, 10, 11, 12),
      jupiter: places(6, 8, 11, 12),
      venus: places(1, 2, 3, 4, 5, 8, 9, 11),
      saturn: places(1, 2, 4, 7, 8, 9, 10, 11),
      lagnam: places(1, 2, 4, 6, 8, 10, 11),
    },
    jupiter: {
      sun: places(1, 2, 3, 4, 7, 8, 9, 10, 11),
      moon: places(2, 5, 7, 9, 11),
      mars: places(1, 2, 4, 7, 8, 10, 11),
      mercury: places(1, 2, 4, 5, 6, 9, 10, 11),
      jupiter: places(1, 2, 3, 4, 7, 8, 10, 11),
      venus: places(2, 5, 6, 9, 10, 11),
      saturn: places(3, 5, 6, 12),
      lagnam: places(1, 2, 4, 5, 6, 7, 9, 10, 11),
    },
    venus: {
      sun: places(8, 11, 12),
      moon: places(1, 2, 3, 4, 5, 8, 9, 11, 12),
      mars: places(3, 5, 6, 9, 11, 12),
      mercury: places(3, 5, 6, 9, 11),
      jupiter: places(5, 8, 9, 10, 11),
      venus: places(1, 2, 3, 4, 5, 8, 9, 10, 11),
      saturn: places(3, 4, 5, 8, 9, 10, 11),
      lagnam: places(1, 2, 3, 4, 5, 8, 9, 11),
    },
    saturn: {
      sun: places(1, 2, 4, 7, 8, 10, 11),
      moon: places(3, 6, 11),
      mars: places(3, 5, 6, 10, 11, 12),
      mercury: places(6, 8, 9, 10, 11, 12),
      jupiter: places(5, 6, 11, 12),
      venus: places(6, 11, 12),
      saturn: places(3, 5, 6, 11),
      lagnam: places(1, 3, 4, 6, 10, 11),
    },
  },
};

export const TABLES = [SIGN_LORDS, EXALTATION, SUN_LIMIT_DEGREES, ASPECTS, BENEFIC_PLACES] as const;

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
export function sunLimitOf(body: Body): SunLimit | undefined {
  const degrees = SUN_LIMIT_DEGREES.values[body];
  if (degrees === undefined) return undefined;
  return { forward: degrees.forward * DEGREE_MAS, backward: degrees.backward * DEGREE_MAS };
}

/**
 * Sarvashtakavarga: the points of all seven planets in each sign, Mesham first. They always add
 * up to 337, so they compare the signs of one chart and are not a mark for the chart.
 */
export function pointsBySign(signs: Readonly<Record<Counted | "lagnam", Sign>>): readonly number[] {
  const points = Array.from({ length: 12 }, () => 0);
  for (const rows of Object.values(BENEFIC_PLACES.values)) {
    for (const [from, houses] of Object.entries(rows)) {
      for (const one of houses) {
        const at = signAfter(signs[from as Counted | "lagnam"], one - 1);
        points[at - 1] = (points[at - 1] ?? 0) + 1;
      }
    }
  }
  return points;
}

/** The ids of the tables that decide a condition. Results record them. */
export function tablesUsed(condition: Condition): readonly string[] {
  const used = new Set<string>();
  for (const leaf of leavesOf(condition)) {
    if (leaf.kind === "aspects") used.add(ASPECTS.id);
    if (leaf.kind === "ownsHouse" || leaf.kind === "dignity" || lordsIn(leaf).length > 0) {
      used.add(SIGN_LORDS.id);
    }
    if (leaf.kind === "dignity") used.add(EXALTATION.id);
    if (leaf.kind === "clearOfSun") used.add(SUN_LIMIT_DEGREES.id);
  }
  return [...used].sort();
}
