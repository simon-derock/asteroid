import type { Board, Language, Placement, SignNumber, SquaresView } from "../present/contract.ts";
import { phrasesIn, squaresView } from "../present/index.ts";
import { CHARTS } from "../rules/index.ts";
import { type Piece, type Sources, sourcesAt, squaresInSteps } from "../solver/index.ts";
import { sign } from "../units/angle.ts";
import type { Loaded } from "./data.ts";
import { openTimes } from "./hours.ts";
import { siteOf } from "./site.ts";

/**
 * What a piece can do while it is in the hand (BOARD-002, BOARD-003, BOARD-005). Between two steps
 * there is about a millisecond of work, so the caller can let others go first, or stop.
 */
export function* squaresOf(
  { index, zones }: Loaded,
  board: Board,
  body: Placement["body"],
  language: Language,
): Generator<void, SquaresView> {
  const site = siteOf(zones, board.place);
  const sources = sourcesAt(index, site);
  const pieces = piecesOf(board);
  const needsLagnam = body === "lagnam" || pieces.some(isFixedLagnam);
  if (needsLagnam && sources.lagnamAt === undefined) return withoutLagnam(language);
  const squares = yield* squaresInSteps(body, pieces, openTimes(board, site), sources);
  return squaresView(body, squares, language);
}

export function piecesOf(board: Board): readonly Piece[] {
  return board.placements.map(({ body, chart, sign: number, wish }) => ({
    body,
    chart,
    sign: sign(number),
    wish,
  }));
}

/** False near the poles for a board that has to have a Lagnam. Nothing can fit it there. */
export function canBeJudged(pieces: readonly Piece[], sources: Sources): boolean {
  return sources.lagnamAt !== undefined || !pieces.some(isFixedLagnam);
}

const isFixedLagnam = ({ body, wish }: Piece): boolean => body === "lagnam" && wish === "must";

/** Near the poles no square can be used, and all of them give the same reason. */
function withoutLagnam(language: Language): SquaresView {
  const why = phrasesIn(language).limit({ kind: "noLagnam" });
  const squares = Array.from({ length: 12 }, (_, i) => ({
    sign: (i + 1) as SignNumber,
    matches: 0,
    why,
  }));
  const charts = CHARTS.map((chart) => [chart, squares]);
  return { locked: false, squares: Object.fromEntries(charts) as SquaresView["squares"] };
}
