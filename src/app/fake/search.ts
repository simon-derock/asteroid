import type { Board, BoardChart, Placement, SignNumber } from "../../present/contract.ts";
import { longitude, signIn } from "./sky.ts";

// Finds windows in the invented sky by walking through it in even steps. Slow and simple.

const HOUR = 3_600_000;
const MOST_STEPS = 27_000;
const CHARTS: readonly BoardChart[] = ["D1", "D9", "D10"];

export interface Span {
  readonly start: number;
  readonly end: number;
}

export interface Walk {
  readonly from: number;
  readonly to: number;
  readonly step: number;
  readonly offset: number;
}

export function walkOver(board: Board, piece?: Placement["body"]): Walk {
  const offset = offsetOf(board.place.zone, board.from);
  const from = Date.parse(`${board.from}T00:00:00Z`) - offset;
  const to = Date.parse(`${board.to}T00:00:00Z`) - offset + 24 * HOUR;
  const fast =
    piece === "lagnam" || board.hours || board.placements.some((p) => p.body === "lagnam");
  return { from, to, offset, step: Math.max(fast ? HOUR / 3 : HOUR * 2, (to - from) / MOST_STEPS) };
}

export function windowsOf(board: Board): readonly Span[] {
  const walk = walkOver(board);
  const fits = (at: number): boolean => matches(board, walk, at, undefined);
  const found: Span[] = [];
  let start: number | undefined;
  for (let at = walk.from; at < walk.to; at += walk.step) {
    const inside = fits(at);
    if (inside && start === undefined)
      start = at === walk.from ? at : edge(fits, at - walk.step, at);
    if (!inside && start !== undefined) {
      found.push({ start, end: edge((t) => !fits(t), at - walk.step, at) });
      start = undefined;
    }
  }
  if (start !== undefined) found.push({ start, end: walk.to });
  return found;
}

/** How many windows each square would give, for one piece, in all three charts. */
export function countSquares(
  board: Board,
  piece: Placement["body"],
): { readonly locked: boolean; readonly counts: Readonly<Record<BoardChart, readonly number[]>> } {
  const walk = walkOver(board, piece);
  const counts = { D1: Array(13).fill(0), D9: Array(13).fill(0), D10: Array(13).fill(0) };
  const seen = { D1: Array(13).fill(-2), D9: Array(13).fill(-2), D10: Array(13).fill(-2) };
  const signs = new Set<SignNumber>();
  const { longitude: east } = board.place;
  let index = 0;
  for (let at = walk.from; at < walk.to; at += walk.step, index++) {
    const degrees = longitude(piece, at, east);
    signs.add(signIn("D1", degrees));
    if (!inHours(board, walk, at)) continue;
    for (const chart of CHARTS) {
      if (!matches(board, walk, at, { piece, chart })) continue;
      const sign = signIn(chart, degrees);
      if (seen[chart][sign] !== index - 1) counts[chart][sign]++;
      seen[chart][sign] = index;
    }
  }
  return { locked: signs.size === 1, counts };
}

export function prefersMet(board: Board, at: number): number {
  return board.placements.filter((p) => p.wish === "prefer" && holds(p, at, board)).length;
}

function matches(
  board: Board,
  walk: Walk,
  at: number,
  moving: { readonly piece: Placement["body"]; readonly chart: BoardChart } | undefined,
): boolean {
  if (!inHours(board, walk, at)) return false;
  return board.placements.every(
    (p) =>
      p.wish === "prefer" ||
      (p.body === moving?.piece && p.chart === moving.chart) ||
      holds(p, at, board),
  );
}

function holds(p: Placement, at: number, board: Board): boolean {
  return signIn(p.chart, longitude(p.body, at, board.place.longitude)) === p.sign;
}

function inHours(board: Board, walk: Walk, at: number): boolean {
  if (!board.hours) return true;
  const time = new Date(at + walk.offset).toISOString().slice(11, 16);
  const { from, to } = board.hours;
  return from <= to ? time >= from && time < to : time >= from || time < to;
}

function edge(happened: (at: number) => boolean, before: number, after: number): number {
  let low = before;
  let high = after;
  while (high - low > 1000) {
    const middle = (low + high) / 2;
    if (happened(middle)) high = middle;
    else low = middle;
  }
  return Math.round(high / 1000) * 1000;
}

function offsetOf(zone: string, date: string): number {
  const at = Date.parse(`${date}T12:00:00Z`);
  const local = new Date(at).toLocaleString("sv-SE", { timeZone: zone });
  return Date.parse(`${local.replace(" ", "T")}Z`) - at;
}
