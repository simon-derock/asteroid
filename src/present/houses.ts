import { SIGN_LORDS } from "../rules/tables.ts";
import { nth } from "./bilingual.ts";
import type { Language, PieceView, SignNumber } from "./contract.ts";
import { PIECES, signTerm } from "./terms.ts";

/** One line of the table of houses. Houses are whole signs, counted from the Lagnam. */
export interface HouseRow {
  readonly house: number;
  readonly sign: string;
  readonly lord: string;
  /** The house in which that lord stands. */
  readonly lordIn: number;
  readonly standing: readonly string[];
}

/** Two or more planets in one sign. */
export interface Meeting {
  readonly sign: string;
  readonly house: number | undefined;
  readonly names: readonly string[];
}

const SIGNS_IN_ORDER = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as const satisfies SignNumber[];

/** The house of a sign, or undefined where the Sun's path never rises and there is no Lagnam. */
export function houseOf(sign: SignNumber, pieces: readonly PieceView[]): number | undefined {
  const lagnam = pieces.find(({ body }) => body === "lagnam");
  return lagnam && ((sign - lagnam.sign + 12) % 12) + 1;
}

/** All twelve houses from the first, or none without a Lagnam. */
export function housesOf(pieces: readonly PieceView[], language: Language): readonly HouseRow[] {
  return SIGNS_IN_ORDER.flatMap((sign): HouseRow[] => {
    const house = houseOf(sign, pieces);
    const lord = nth(SIGN_LORDS.values, sign, "sign");
    const lordSign = pieces.find(({ body }) => body === lord)?.sign;
    const lordIn = lordSign && houseOf(lordSign, pieces);
    if (!house || !lordIn) return [];
    return [
      {
        house,
        sign: signTerm(sign)[language],
        lord: PIECES[lord][language],
        lordIn,
        standing: planetsIn(sign, pieces),
      },
    ];
  }).sort((a, b) => a.house - b.house);
}

export function meetingsOf(pieces: readonly PieceView[], language: Language): readonly Meeting[] {
  return SIGNS_IN_ORDER.map((sign) => ({
    sign: signTerm(sign)[language],
    house: houseOf(sign, pieces),
    names: planetsIn(sign, pieces),
  })).filter(({ names }) => names.length > 1);
}

/** The Lagnam is a point on the horizon and not a planet, so it stands nowhere. */
function planetsIn(sign: SignNumber, pieces: readonly PieceView[]): readonly string[] {
  return pieces
    .filter((piece) => piece.sign === sign && piece.body !== "lagnam")
    .map(({ name }) => name);
}
