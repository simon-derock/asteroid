import type { BoardChart, BodyId, Placement, SignNumber, Wish } from "../../present/contract.ts";
import { opposite } from "./ring.ts";

export const BOARD_CHARTS: readonly BoardChart[] = ["D1", "D9", "D10"];

export type Piece = Placement["body"];
export type Arrangement = readonly Placement[];

/** The order of the tray. Rahu stands for the pair (BOARD-004). */
export const PIECES: readonly Piece[] = [
  "sun",
  "moon",
  "mars",
  "mercury",
  "jupiter",
  "venus",
  "saturn",
  "lagnam",
  "rahu",
];

/** A piece in the user's hand. `end` says which of the pair was picked up. */
export interface Held {
  readonly piece: Piece;
  readonly end?: "ketu";
  /** The chart it was lifted from, when it was already on the board. */
  readonly from?: BoardChart;
}

/** What is drawn in a square. Unlike a placement, Ketu is drawn too. */
export interface Drawn {
  readonly body: BodyId | "lagnam";
  readonly wish: Wish;
}

export function placementOf(
  arrangement: Arrangement,
  piece: Piece,
  chart: BoardChart,
): Placement | undefined {
  return arrangement.find((p) => p.body === piece && p.chart === chart);
}

/** Puts a piece down. A piece has at most one square in each chart, so an older one is replaced. */
export function put(arrangement: Arrangement, placement: Placement): Arrangement {
  const at = arrangement.findIndex((p) => p.body === placement.body && p.chart === placement.chart);
  return at < 0 ? [...arrangement, placement] : arrangement.with(at, placement);
}

/** Sets a piece free again in one chart (BOARD-007). */
export function free(arrangement: Arrangement, piece: Piece, chart: BoardChart): Arrangement {
  return arrangement.filter((p) => p.body !== piece || p.chart !== chart);
}

export function wish(
  arrangement: Arrangement,
  piece: Piece,
  chart: BoardChart,
  to: Wish,
): Arrangement {
  return arrangement.map((p) => (p.body === piece && p.chart === chart ? { ...p, wish: to } : p));
}

/** Everything that stands in one square, Ketu included. */
export function standingIn(
  arrangement: Arrangement,
  chart: BoardChart,
  sign: SignNumber,
): readonly Drawn[] {
  const drawn: Drawn[] = [];
  for (const p of arrangement) {
    if (p.chart !== chart) continue;
    if (p.sign === sign) drawn.push({ body: p.body, wish: p.wish });
    if (p.body === "rahu" && opposite(p.sign) === sign) drawn.push({ body: "ketu", wish: p.wish });
  }
  return drawn;
}

/** The piece to lift when something drawn is touched: Ketu lifts the pair by its other end. */
export function lift(body: Drawn["body"], from?: BoardChart): Held {
  const chart = from ? { from } : {};
  return body === "ketu" ? { piece: "rahu", end: "ketu", ...chart } : { piece: body, ...chart };
}

/** The sign the engine must be asked about when the held piece is over `sign`. */
export function targetSign(held: Held, sign: SignNumber): SignNumber {
  return held.end === "ketu" ? opposite(sign) : sign;
}
