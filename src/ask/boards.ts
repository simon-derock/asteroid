import type { BoardChart, Placement, SignNumber, Wish } from "../present/contract.ts";
import { houseFrom, sign } from "../units/angle.ts";
import type { HouseNumber, Piece } from "./sense.ts";

// A board holds signs, but people also name houses. A house is a sign only once the sign it is
// counted from is known, so one wish can stand for up to twelve boards, one for each start.

/** Where one planet should be: in one of the signs, or in one of the houses from `from`. */
export type Where =
  | { readonly kind: "signs"; readonly signs: readonly SignNumber[] }
  | { readonly kind: "houses"; readonly houses: readonly HouseNumber[]; readonly from: Piece };

export interface Wanted {
  readonly piece: Piece;
  readonly chart: BoardChart;
  readonly where: Where;
  readonly wish: Wish;
  /** Anywhere but there. */
  readonly not: boolean;
}

/** Wishes that hold together. A question with "or" gives several such lists. */
export type Together = readonly Wanted[];

/** More boards than this no longer help anyone. */
export const MOST_BOARDS = 48;

const SIGNS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as const;

type Body = Placement["body"];
/** One square to fill: a body in a chart. Ketu has none, because it is opposite Rahu. */
interface Square {
  readonly body: Body;
  readonly chart: BoardChart;
  readonly wish: Wish;
}

/**
 * Every way to place the pieces so that all wishes of one list hold, in the order of the signs.
 * Returns `tooMany` instead of more than `MOST_BOARDS`, and an empty list for a contradiction.
 */
export function placementsFor(
  either: readonly Together[],
): readonly (readonly Placement[])[] | "tooMany" {
  const found = new Map<string, readonly Placement[]>();
  for (const wishes of either) {
    for (const placements of waysToPlace(wishes, squaresOf(wishes))) {
      found.set(JSON.stringify(placements), placements);
      if (found.size > MOST_BOARDS) return "tooMany";
    }
  }
  return [...found.values()];
}

const bodyOf = (piece: Piece): Body => (piece === "ketu" ? "rahu" : piece);
const keyOf = (piece: Piece, chart: BoardChart): string => `${chart} ${bodyOf(piece)}`;

/** The starts of houses come first, so that every later square can be checked at once. */
function squaresOf(wishes: Together): readonly Square[] {
  const squares = new Map<string, Square>();
  const add = (piece: Piece, chart: BoardChart, wish: Wish) => {
    const key = keyOf(piece, chart);
    if (!squares.has(key)) squares.set(key, { body: bodyOf(piece), chart, wish });
  };
  for (const { where, chart } of wishes)
    if (where.kind === "houses") add(where.from, chart, "must");
  for (const { piece, chart, wish } of wishes) add(piece, chart, wish);
  return [...squares.values()];
}

type Placed = ReadonlyMap<string, SignNumber>;

function* waysToPlace(wishes: Together, squares: readonly Square[]): Iterable<Placement[]> {
  yield* fill(new Map(), 0);

  function* fill(placed: Placed, next: number): Iterable<Placement[]> {
    const square = squares[next];
    if (square === undefined) {
      yield squares.map(({ body, chart, wish }) => ({
        body,
        chart,
        sign: placed.get(keyOf(body, chart)) ?? 1,
        wish,
      }));
      return;
    }
    for (const at of SIGNS) {
      const more = new Map(placed).set(keyOf(square.body, square.chart), at);
      if (wishes.every((wanted) => holds(wanted, more) !== false)) yield* fill(more, next + 1);
    }
  }
}

/** Undefined while one of the pieces is not placed yet. */
function holds({ piece, chart, where, not }: Wanted, placed: Placed): boolean | undefined {
  const at = signOf(piece, chart, placed);
  if (at === undefined) return undefined;
  if (where.kind === "signs") return where.signs.includes(at) !== not;
  const start = signOf(where.from, chart, placed);
  if (start === undefined) return undefined;
  const house: number = houseFrom(sign(start), sign(at));
  return where.houses.some((one) => one === house) !== not;
}

function signOf(piece: Piece, chart: BoardChart, placed: Placed): SignNumber | undefined {
  const at = placed.get(keyOf(piece, chart));
  return at !== undefined && piece === "ketu" ? opposite(at) : at;
}

const opposite = (at: SignNumber): SignNumber => (at > 6 ? at - 6 : at + 6) as SignNumber;
