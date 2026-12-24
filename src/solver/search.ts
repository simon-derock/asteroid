import { type Condition, needsPlace } from "../rules/index.ts";
import type { Interval, UtcMs } from "../units/instant.ts";
import type { SearchSources } from "./readers.ts";
import { type Slice, slicesOf } from "./slices.ts";
import { windowsWhere } from "./solve.ts";
import { atLeast, NO_WINDOWS, union, type Windows } from "./windows.ts";

/** One board: what has to hold, and what is only welcome (SOLVE-007). */
export interface Wishes {
  readonly must: readonly Condition[];
  readonly prefer: readonly Condition[];
}

export interface Query {
  /** A time fits when it fits any of these. */
  readonly boards: readonly Wishes[];
  /** The time to search. Opening hours are one window for each day. */
  readonly within: Windows;
}

export interface Found {
  readonly window: Interval;
  /** The most preferences that hold at one time somewhere in the window. */
  readonly preferred: number;
  /** The first stretch of the window in which that many hold. */
  readonly best: Interval;
}

export interface SearchStep {
  /** Finished windows, in order of time. Often empty. */
  readonly found: readonly Found[];
  /** Everything before this has been searched. */
  readonly until: UtcMs;
}

const DAY = 86_400_000;
/** Each step is a few milliseconds of work, so that the caller can cancel in between. */
const STEP = 64 * DAY;
/** The Lagnam passes 108 signs of D9 a day, so steps that may need it are shorter. */
const LOCAL_STEP = 8 * DAY;

/** Every match, best first: more preferences met, then earlier (SOLVE-007, SOLVE-008). */
export function search(query: Query, sources: SearchSources): readonly Found[] {
  return ranked([...searchInSteps(query, sources)].flatMap((step) => step.found));
}

/** Starts are all different, so the order never depends on how the list was made. */
export function ranked(found: readonly Found[]): readonly Found[] {
  return [...found].sort((a, b) => b.preferred - a.preferred || a.window.start - b.window.start);
}

/** The same matches as `search`, as they are found. Stop asking for steps to cancel. */
export function* searchInSteps(query: Query, sources: SearchSources): Generator<SearchStep, void> {
  let open: Found | undefined;
  for (const { windows, end } of stepsOf(query, sources)) {
    const found: Found[] = [];
    for (const piece of matchesIn(query.boards, windows, sources)) {
      if (open === undefined) open = piece;
      else if (open.window.end === piece.window.start) open = joined(open, piece);
      else {
        found.push(open);
        open = piece;
      }
    }
    // A window that reaches the end of the step may go on in the next one.
    if (open !== undefined && open.window.end < end) {
      found.push(open);
      open = undefined;
    }
    yield { found, until: end };
  }
  if (open !== undefined) yield { found: [open], until: open.window.end };
}

/** The time to search in steps that take a few milliseconds each. */
export function stepsOf(
  { boards, within }: Query,
  { index }: SearchSources,
): Generator<Slice, void> {
  const local = boards.some(({ must, prefer }) => [...must, ...prefer].some(needsPlace));
  return slicesOf(within, Math.max(1, Math.round((local ? LOCAL_STEP : STEP) / index.pace)));
}

function matchesIn(
  boards: readonly Wishes[],
  within: Windows,
  sources: SearchSources,
): readonly Found[] {
  let matches = NO_WINDOWS;
  /** Where at least 1, 2, 3 ... preferences of one board hold together. */
  const levels: Windows[] = [];
  for (const { must, prefer } of boards) {
    const own = windowsWhere({ kind: "all", of: must }, within, sources);
    matches = union(matches, own);
    const lists = prefer.map((condition) => windowsWhere(condition, own, sources));
    for (let count = 1; count <= lists.length; count++) {
      const together = atLeast(count, lists);
      if (together.length === 0) break;
      levels[count - 1] = union(levels[count - 1] ?? NO_WINDOWS, together);
    }
  }
  return matches.map((window) => {
    for (let count = levels.length; count > 0; count--) {
      const best = levels[count - 1]?.find(
        ({ start, end }) => start < window.end && end > window.start,
      );
      if (best) return { window, preferred: count, best };
    }
    return { window, preferred: 0, best: window };
  });
}

/** Two halves of one window that a step cut through. */
function joined(first: Found, second: Found): Found {
  const window = { start: first.window.start, end: second.window.end };
  if (first.preferred !== second.preferred) {
    const better = first.preferred > second.preferred ? first : second;
    return { window, preferred: better.preferred, best: better.best };
  }
  const { best, preferred } = first;
  if (best.end !== second.best.start) return { window, preferred, best };
  return { window, preferred, best: { start: best.start, end: second.best.end } };
}
