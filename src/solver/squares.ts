import { CHARTS, type Chart, type Condition, type Point, type SignIn } from "../rules/index.ts";
import { FULL_CIRCLE_MAS, houseFrom, type Mas, type Sign, sign, wrapMas } from "../units/angle.ts";
import type { UtcMs } from "../units/instant.ts";
import { readerOf, type SearchSources } from "./readers.ts";
import type { Wishes } from "./search.ts";
import { slicesOf } from "./slices.ts";
import { costOf, windowsWhere } from "./solve.ts";
import { countVisits } from "./visits.ts";
import type { Windows } from "./windows.ts";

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
  const steps = squaresInSteps(body, pieces, within, sources);
  let step = steps.next();
  while (!step.done) step = steps.next();
  return step.value;
}

/** The same in steps of a few milliseconds. Stop asking for steps to cancel. */
export function* squaresInSteps(
  body: Point,
  pieces: readonly Piece[],
  within: Windows,
  sources: SearchSources,
): Generator<void, Squares> {
  if (body === "ketu") {
    return turnedAround(yield* squaresInSteps("rahu", pieces, within, sources));
  }
  const placed = pieces.filter(({ wish }) => wish === "must").map(withRahuForKetu);
  const tallies = CHARTS.map((chart) => {
    const others = placed.filter((piece) => piece.body !== body || piece.chart !== chart);
    return { chart, others, tally: new Tally(body, chart, sources) };
  });
  for (const { windows } of slicesOf(within, stepFor(placed, sources))) {
    let shared: Windows | undefined;
    for (const { others, tally } of tallies) {
      // Without the piece in the hand on the board, all three charts ask about the same times.
      const all: Condition = { kind: "all", of: others.map(conditionOf) };
      const isShared = others.length === placed.length;
      const matches = (isShared ? shared : undefined) ?? windowsWhere(all, windows, sources);
      if (isShared) shared = matches;
      tally.add(matches);
      yield;
    }
  }
  const charts: Partial<Record<Chart, readonly Square[]>> = {};
  for (const { chart, others, tally } of tallies) {
    const why = new Reasons(body, chart, others, within, tally.any, sources);
    const squares: Square[] = [];
    for (const sign of SIGNS) {
      const windows = tally.counts[sign] as number;
      if (windows > 0) squares.push({ sign, windows });
      else squares.push({ sign, windows: 0, blocked: yield* why.blocked(sign) });
    }
    charts[chart] = squares;
  }
  return { locked: isLocked(body, within, sources), charts: charts as Squares["charts"] };
}

/** Whether one D1 sign lasts from the first instant searched to the last. Stops at a change. */
function isLocked(body: Point, within: Windows, sources: SearchSources): boolean {
  const [first] = within;
  const last = within[within.length - 1];
  if (first === undefined || last === undefined) return false;
  const reader = readerOf({ kind: "sign", body, chart: "D1" }, sources);
  reader.seek(first.start, last.end);
  const sign = reader.value;
  while (reader.until < last.end) {
    // A block of the index can end here without a change of sign.
    reader.seek(reader.until, last.end);
    if (reader.value !== sign) return false;
  }
  return true;
}

/** With the Lagnam on the board a step is as long as one block of its index. */
function stepFor(placed: readonly Piece[], { index }: SearchSources): number {
  const days = placed.some((piece) => piece.body === "lagnam") ? 16 : 64;
  return Math.max(1, Math.round((days * DAY) / index.pace));
}

/** Adds up visits from one stretch of time to the next. A visit cut in two counts once. */
class Tally {
  readonly counts = new Array<number>(13).fill(0);
  any = false;
  private readonly body: Point;
  private readonly chart: Chart;
  private readonly sources: SearchSources;
  private end = Number.NEGATIVE_INFINITY;

  constructor(body: Point, chart: Chart, sources: SearchSources) {
    this.body = body;
    this.chart = chart;
    this.sources = sources;
  }

  add(windows: Windows): void {
    const [first] = windows;
    const last = windows[windows.length - 1];
    if (first === undefined || last === undefined) return;
    this.any = true;
    const found = countVisits(this.body, this.chart, windows, this.sources);
    for (let sign = 1; sign <= 12; sign++) {
      this.counts[sign] = (this.counts[sign] as number) + (found[sign] as number);
    }
    if (first.start === this.end) {
      const sign = this.signAt(first.start);
      if (sign === this.signAt(first.start - 1)) {
        this.counts[sign] = (this.counts[sign] as number) - 1;
      }
    }
    this.end = last.end;
  }

  private signAt(at: number): Sign {
    const { index, lagnamAt } = this.sources;
    const longitude =
      this.body === "lagnam"
        ? (lagnamAt as NonNullable<typeof lagnamAt>)(at as UtcMs)
        : wrapMas(index.sky.exactSiderealLongitude(this.body, at as UtcMs));
    return index.signIn(this.chart, longitude);
  }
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
  private visits: ReadonlySet<Sign> | undefined;
  private readonly beside = new Map<Piece, ReadonlySet<Sign>>();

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

  *blocked(sign: Sign): Generator<void, Blocked> {
    const { body, others, sources } = this;
    const same = others.filter((piece) => piece.body === body);
    if (same.length > 0) {
      this.linked ??= linkedSigns(sources.index.signIn, same)[this.chart];
      if (!this.linked.includes(sign)) {
        return { kind: "linkedChart", charts: same.map((piece) => piece.chart) };
      }
    }
    const near = this.nearLimit(sign);
    if (near) return near;
    this.visits ??= yield* this.signsWhile([]);
    if (!this.visits.has(sign)) {
      return { kind: "notInRange", visits: SIGNS.filter((one) => this.visits?.has(one)) };
    }
    if (!this.othersMeet) return { kind: "othersNeverMeet" };
    const never: Piece[] = [];
    for (const piece of others) if (!(yield* this.everMeets(sign, piece))) never.push(piece);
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

  /** The signs the body visits while these pieces are in place. Stops once it has seen all. */
  private *signsWhile(pieces: readonly Piece[]): Generator<void, ReadonlySet<Sign>> {
    const { body, chart, within, sources } = this;
    const condition: Condition = { kind: "all", of: pieces.map(conditionOf) };
    const found = new Set<Sign>();
    for (const { windows } of slicesOf(within, stepFor(pieces, sources))) {
      const counts = countVisits(body, chart, windowsWhere(condition, windows, sources), sources);
      for (const sign of SIGNS) if ((counts[sign] as number) > 0) found.add(sign);
      if (found.size === SIGNS.length) break;
      yield;
    }
    return found;
  }

  /** Looks through the times of the slower of the two, and stops at the first meeting. */
  private *everMeets(sign: Sign, piece: Piece): Generator<void, boolean> {
    const { body, chart, within, sources } = this;
    const square = conditionOf({ body, chart, sign, wish: "must" });
    const condition = conditionOf(piece);
    if (costOf(condition) <= costOf(square)) {
      let signs = this.beside.get(piece);
      if (signs === undefined) {
        signs = yield* this.signsWhile([piece]);
        this.beside.set(piece, signs);
      }
      return signs.has(sign);
    }
    // Short stretches first, since most pairs meet soon.
    const day = Math.max(1, Math.round(DAY / sources.index.pace));
    for (const outer of slicesOf(within, 64 * day)) {
      const there = windowsWhere(square, outer.windows, sources);
      for (const inner of slicesOf(there, day, 2)) {
        if (windowsWhere(condition, inner.windows, sources).length > 0) return true;
      }
      yield;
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
