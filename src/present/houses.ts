import { ASPECTS, COUNTED, type Counted, pointsBySign, SIGN_LORDS } from "../rules/index.ts";
import { houseFrom, sign as signOf } from "../units/angle.ts";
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
  /** Short names, because several may share a narrow cell. */
  readonly standing: readonly string[];
  /** The seven planets with a full aspect on the house. No text gives Rahu and Ketu one. */
  readonly seenBy: readonly string[];
  /** Sarvashtakavarga. All twelve add up to 337. */
  readonly points: number;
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
  const points = pointsOf(pieces);
  if (!points) return [];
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
        standing: planetsIn(sign, pieces).map(({ shortName }) => shortName),
        seenBy: pieces
          .filter(({ body, sign: from }) => isCounted(body) && sees(body, from, sign))
          .map(({ shortName }) => shortName),
        points: points[sign - 1] ?? 0,
      },
    ];
  }).sort((a, b) => a.house - b.house);
}

export function meetingsOf(pieces: readonly PieceView[], language: Language): readonly Meeting[] {
  return SIGNS_IN_ORDER.map((sign) => ({
    sign: signTerm(sign)[language],
    house: houseOf(sign, pieces),
    names: planetsIn(sign, pieces).map(({ name }) => name),
  })).filter(({ names }) => names.length > 1);
}

/** The Lagnam is a point on the horizon and not a planet, so it stands nowhere. */
function planetsIn(sign: SignNumber, pieces: readonly PieceView[]): readonly PieceView[] {
  return pieces.filter((piece) => piece.sign === sign && piece.body !== "lagnam");
}

const isCounted = (body: PieceView["body"]): body is Counted =>
  (COUNTED as readonly string[]).includes(body);

function sees(body: Counted, from: SignNumber, to: SignNumber): boolean {
  return ASPECTS.values[body].includes(houseFrom(signOf(from), signOf(to)));
}

/** Undefined without a Lagnam, which gives points of its own. */
function pointsOf(pieces: readonly PieceView[]): readonly number[] | undefined {
  const signs = new Map(pieces.map(({ body, sign }) => [body, signOf(sign)] as const));
  const needed = [...COUNTED, "lagnam"] as const;
  if (needed.some((body) => !signs.has(body))) return undefined;
  return pointsBySign(
    Object.fromEntries(needed.map((body) => [body, signs.get(body)])) as Parameters<
      typeof pointsBySign
    >[0],
  );
}
