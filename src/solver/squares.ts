import { CHARTS, type Chart, type Condition, type Point, type SignIn } from "../rules/index.ts";
import { FULL_CIRCLE_MAS, houseFrom, type Mas, type Sign, sign } from "../units/angle.ts";
import type { SearchSources } from "./readers.ts";
import type { Wishes } from "./search.ts";
import { slicesOf } from "./slices.ts";
import { costOf, windowsWhere } from "./solve.ts";
import { countVisits } from "./visits.ts";
import { type Windows, windowsOf } from "./windows.ts";

// What the board knows while a piece is in the hand. It returns facts, never sentences.

/** A piece on the board. A planet that is free to be anywhere is simply not listed (BOARD-007). */
export interface Piece {
  readonly body: Point;
  readonly chart: Chart;
  readonly sign: Sign;
  readonly wish: "must" | "prefer";
}

/** Why a piece cannot go to a square (BOARD-003). The first reason that applies is given. */
export type Blocked =
  /** The sign this body has in other charts leaves no room for this one (BOARD-006). */
  | { readonly kind: "linkedChart"; readonly charts: readonly Chart[] }
  /** The two are never further apart than this, in whole degrees rounded up. */
  | { readonly kind: "staysNear"; readonly body: Point; readonly degrees: number }
  /** It is not in this sign at any time searched. `visits` are the signs it does reach. */
  | { readonly kind: "notInRange"; readonly visits: readonly Sign[] }
  /** The other pieces have no match among themselves, wherever this one goes. */
  | { readonly kind: "othersNeverMeet" }
  /** Each of these pieces alone never meets this square in the time searched. */
  | { readonly kind: "neverWith"; readonly pieces: readonly Piece[] }
  /** Each other piece meets this square at some time, but never all at once. */
  | { readonly kind: "neverWithAll" };

export type Square =
  | { readonly sign: Sign; readonly windows: number; readonly blocked?: never }
  | { readonly sign: Sign; readonly windows: 0; readonly blocked: Blocked };

export interface Squares {
  /** It keeps one D1 sign during all the time searched (BOARD-005). */
  readonly locked: boolean;
  /** Twelve squares for each chart, Mesham first. */
  readonly charts: Readonly<Record<Chart, readonly Square[]>>;
}

const SIGNS = Array.from({ length: 12 }, (_, i) => sign(i + 1));

/** The pieces as a search. Rahu stands for the pair, so Ketu adds nothing of its own. */
export function wishesOf(pieces: readonly Piece[]): Wishes {
  const conditions = (wish: Piece["wish"]): readonly Condition[] =>
    pieces.filter((piece) => piece.wish === wish).map(conditionOf);
  return { must: conditions("must"), prefer: conditions("prefer") };
}

/**
 * The squares `body` can take in each chart while the other pieces stay (BOARD-002). A square
 * already taken by the same body in that chart is ignored, as if the piece were in the hand.
 */
export function squaresFor(
  body: Point,
  pieces: readonly Piece[],
  within: Windows,
  sources: SearchSources,
): Squares {
  if (body === "ketu") return turnedAround(squaresFor("rahu", pieces, within, sources));
  const placed = pieces.filter(({ wish }) => wish === "must").map(withRahuForKetu);
  const own = countVisits(body, "D1", spanOf(within), sources);
  const squaresIn = (chart: Chart): readonly Square[] => {
    const others = placed.filter((piece) => piece.body !== body || piece.chart !== chart);
    const windows = windowsWhere({ kind: "all", of: others.map(conditionOf) }, within, sources);
    const counts = countVisits(body, chart, windows, sources);
    const why = new Reasons(body, chart, others, within, windows.length > 0, sources);
    return SIGNS.map((sign): Square => {
      const matches = counts[sign] as number;
      if (matches > 0) return { sign, windows: matches };
      return { sign, windows: 0, blocked: why.blocked(sign) };
    });
  };
  return {
    // One stay in all, from the first instant searched to the last.
    locked: own.reduce((sum, count) => sum + count, 0) === 1,
    charts: { D1: squaresIn("D1"), D9: squaresIn("D9"), D10: squaresIn("D10") },
  };
}

/** The signs a body can still have in every chart, given its signs in some of them (BOARD-006). */
export function linkedSigns(
  signIn: SignIn,
  known: readonly { readonly chart: Chart; readonly sign: Sign }[],
): Readonly<Record<Chart, readonly Sign[]>> {
  const found = { D1: new Set<Sign>(), D9: new Set<Sign>(), D10: new Set<Sign>() };
  // No border of D1, D9 or D10 lies inside one of these cells, so its start speaks for all of it.
  for (let start = 0; start < FULL_CIRCLE_MAS; start += CELL_MAS) {
    if (known.some(({ chart, sign }) => signIn(chart, start as Mas) !== sign)) continue;
    for (const chart of CHARTS) found[chart].add(signIn(chart, start as Mas));
  }
  const sorted = (chart: Chart): readonly Sign[] => SIGNS.filter((sign) => found[chart].has(sign));
  return { D1: sorted("D1"), D9: sorted("D9"), D10: sorted("D10") };
}

/** The largest length that divides both a D9 and a D10 part: 0°20′. */
const CELL_MAS = 1_200_000;

/**
 * The furthest that two bodies are seen apart along the ecliptic, rounded up to whole degrees.
 * Source: largest gap in DE440s, looked up every 12 hours from 1900 to 2100 with Skyfield 1.55:
 * 27.79, 47.27 and 73.76 degrees.
 */
const MOST_APART: readonly (readonly [Point, Point, number])[] = [
  ["sun", "mercury", 28],
  ["sun", "venus", 48],
  ["mercury", "venus", 74],
];

/** Finds out why squares have no match. Nothing is worked out before it is needed. */
class Reasons {
  private readonly body: Point;
  private readonly chart: Chart;
  private readonly others: readonly Piece[];
  private readonly within: Windows;
  private readonly othersMeet: boolean;
  private readonly sources: SearchSources;
  private linked: readonly Sign[] | undefined;
  private visits: readonly Sign[] | undefined;
  private readonly beside = new Map<Piece, readonly number[]>();

  constructor(
    body: Point,
    chart: Chart,
    others: readonly Piece[],
    within: Windows,
    othersMeet: boolean,
    sources: SearchSources,
  ) {
    this.body = body;
    this.chart = chart;
    this.others = others;
    this.within = within;
    this.othersMeet = othersMeet;
    this.sources = sources;
  }

  blocked(sign: Sign): Blocked {
    const { body, chart, others, within, sources } = this;
    const same = others.filter((piece) => piece.body === body);
    if (same.length > 0) {
      this.linked ??= linkedSigns(sources.index.signIn, same)[chart];
      if (!this.linked.includes(sign)) {
        return { kind: "linkedChart", charts: same.map((piece) => piece.chart) };
      }
    }
    const near = this.nearLimit(sign);
    if (near) return near;
    if (this.visits === undefined) {
      const counts = countVisits(body, chart, within, sources);
      this.visits = SIGNS.filter((visited) => (counts[visited] as number) > 0);
    }
    if (!this.visits.includes(sign)) return { kind: "notInRange", visits: this.visits };
    if (!this.othersMeet) return { kind: "othersNeverMeet" };
    const never = others.filter((piece) => !this.everMeets(sign, piece));
    return never.length > 0 ? { kind: "neverWith", pieces: never } : { kind: "neverWithAll" };
  }

  private nearLimit(sign: Sign): Blocked | undefined {
    if (this.chart !== "D1") return undefined;
    for (const piece of this.others) {
      if (piece.chart !== "D1") continue;
      const pair = MOST_APART.find(
        ([a, b]) => (a === this.body && b === piece.body) || (b === this.body && a === piece.body),
      );
      if (pair === undefined) continue;
      const [, , degrees] = pair;
      const forward = houseFrom(piece.sign, sign) - 1;
      // Two signs that are n apart have at least n - 1 whole signs between them.
      const least = (Math.min(forward, 12 - forward) - 1) * 30;
      if (least >= degrees) return { kind: "staysNear", body: piece.body, degrees };
    }
    return undefined;
  }

  /** Looks through the times of the slower of the two, and stops at the first meeting. */
  private everMeets(sign: Sign, piece: Piece): boolean {
    const { body, chart, within, sources } = this;
    const square = conditionOf({ body, chart, sign, wish: "must" });
    const condition = conditionOf(piece);
    if (costOf(condition) <= costOf(square)) {
      let counts = this.beside.get(piece);
      if (counts === undefined) {
        counts = countVisits(body, chart, windowsWhere(condition, within, sources), sources);
        this.beside.set(piece, counts);
      }
      return (counts[sign] as number) > 0;
    }
    // Short stretches first, since most pairs meet soon.
    const day = Math.max(1, Math.round(DAY / sources.index.pace));
    for (const outer of slicesOf(within, 64 * day, 2)) {
      const there = windowsWhere(square, outer.windows, sources);
      for (const inner of slicesOf(there, day, 2)) {
        if (windowsWhere(condition, inner.windows, sources).length > 0) return true;
      }
    }
    return false;
  }
}

const DAY = 86_400_000;

function conditionOf(piece: Piece): Condition {
  const { body, chart, sign } = withRahuForKetu(piece);
  return { kind: "inSign", body, chart, signs: [sign] };
}

/** Rahu and Ketu are one piece, opposite each other in every chart (BOARD-004). */
export function withRahuForKetu(piece: Piece): Piece {
  if (piece.body !== "ketu") return piece;
  return { ...piece, body: "rahu", sign: opposite(piece.sign) };
}

function turnedAround({ locked, charts }: Squares): Squares {
  const turn = (squares: readonly Square[]): readonly Square[] =>
    SIGNS.map((sign) => {
      const square = squares[opposite(sign) - 1] as Square;
      if (square.blocked?.kind !== "notInRange") return { ...square, sign };
      const visits = square.blocked.visits.map(opposite).sort((a, b) => a - b);
      return { sign, windows: 0, blocked: { kind: "notInRange", visits } };
    });
  return { locked, charts: { D1: turn(charts.D1), D9: turn(charts.D9), D10: turn(charts.D10) } };
}

function opposite(from: Sign): Sign {
  return sign(((from + 5) % 12) + 1);
}

/** From the first instant to the last, gaps included. */
function spanOf(within: Windows): Windows {
  const [first] = within;
  const last = within[within.length - 1];
  if (first === undefined || last === undefined) return within;
  return windowsOf([{ start: first.start, end: last.end }]);
}
