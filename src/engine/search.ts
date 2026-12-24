import type { Board, Language, SearchEvent, Suggestion } from "../present/contract.ts";
import {
  type BoardMiss,
  goodWindows,
  type PracticalLimit,
  plainFact,
  suggestions,
} from "../present/index.ts";
import type { Condition, Owner } from "../rules/index.ts";
import {
  type Found,
  type NearMiss,
  nearMissesInSteps,
  type Query,
  ranked,
  type Sources,
  searchInSteps,
  sourcesAt,
  wishesOf,
} from "../solver/index.ts";
import { type Interval, utcMs } from "../units/instant.ts";
import type { Loaded } from "./data.ts";
import { findingsDuring, type RuleGroup } from "./findings.ts";
import { openTimes } from "./hours.ts";
import { type Site, siteOf } from "./site.ts";
import { canBeJudged, piecesOf } from "./squares.ts";

/** A longer list would not be read, and the best changes come first. */
const MOST_SUGGESTIONS = 10;

/** What a search is for, beside the pieces on the board. */
export interface Aim {
  /** The rules that may explain a window. */
  readonly group: RuleGroup;
  /** Added to every board. */
  readonly must: readonly Condition[];
  readonly prefer: readonly Condition[];
  readonly owner?: Owner;
  /** The whole window, or the first stretch of it in which most preferences hold. */
  readonly show: "window" | "best";
  /** Said once about the whole result. */
  readonly facts: readonly PracticalLimit[];
}

const ANY_TIME: Aim = { group: "yoga", must: [], prefer: [], show: "window", facts: [] };

/**
 * Every time that fits any of the boards (SOLVE-009). Between two events there are only a few
 * milliseconds of work, so the caller can stop at any of them.
 *
 * Windows arrive in order of time as they are found. When a piece is only preferred, they have to
 * be put in order first, so they arrive together at the end (SOLVE-007).
 */
export function* searchBoards(
  loaded: Loaded,
  boards: readonly Board[],
  language: Language,
  aim: Aim = ANY_TIME,
): Generator<SearchEvent, void> {
  const said = aim.facts.map((limit) => plainFact(limit, language));
  const about = said.length === 0 ? {} : { facts: said };
  const [first] = boards;
  if (first === undefined) {
    yield { kind: "finished", total: 0, suggestions: [], ...about };
    return;
  }
  const site = siteOf(loaded.zones, first.place);
  const sources = sourcesAt(loaded.index, site, aim.owner);
  const parts = partsOf(boards, site, sources, aim);
  const view = (found: Found): readonly SearchEvent[] =>
    goodWindows([judged(loaded, found[aim.show], sources, aim.group)], site.clock, language).map(
      (window) => ({
        kind: "window",
        window,
      }),
    );

  const inOrder = parts.length < 2 && parts.every(({ query }) => hasNoPreference(query));
  const kept: Found[] = [];
  let total = 0;
  for (const [number, { query }] of parts.entries()) {
    for (const { found, until } of searchInSteps(query, sources)) {
      if (inOrder) {
        total += found.length;
        for (const one of found) yield* view(one);
      } else kept.push(...found);
      yield { kind: "progress", done: (number + shareDone(query, until)) / parts.length };
    }
  }
  if (!inOrder) {
    const all = ranked(joined(kept));
    total = all.length;
    for (const one of all) yield* view(one);
  }
  const better = total === 0 ? yield* changesFor(parts, boards, sources, language) : [];
  yield { kind: "finished", total, suggestions: better, ...about };
}

/** The boards that are open at the same hours. Together they make one query for the solver. */
interface Part {
  readonly query: Query;
  /** For each board of the query, its position in the list that was given. */
  readonly positions: readonly number[];
}

function partsOf(
  boards: readonly Board[],
  site: Site,
  sources: Sources,
  aim: Aim,
): readonly Part[] {
  const byTime = new Map<string, number[]>();
  boards.forEach((board, position) => {
    if (!canBeJudged(piecesOf(board), sources)) return;
    const key = JSON.stringify([board.from, board.to, board.hours?.from, board.hours?.to]);
    byTime.set(key, [...(byTime.get(key) ?? []), position]);
  });
  return [...byTime.values()].flatMap((positions): Part[] => {
    const same = positions.flatMap((position) => boards[position] ?? []);
    const [first] = same;
    if (first === undefined) return [];
    const wishes = same.map((board) => {
      const pieces = piecesOf(board);
      const canPrefer = pieces.filter(
        ({ body }) => body !== "lagnam" || sources.lagnamAt !== undefined,
      );
      const { must, prefer } = wishesOf(canPrefer);
      return { must: [...must, ...aim.must], prefer: [...prefer, ...aim.prefer] };
    });
    return [{ query: { boards: wishes, within: openTimes(first, site) }, positions }];
  });
}

const hasNoPreference = ({ boards }: Query): boolean =>
  boards.every(({ prefer }) => prefer.length === 0);

function shareDone({ within }: Query, until: number): number {
  const start = within[0]?.start ?? until;
  const end = within.at(-1)?.end ?? until;
  return end > start ? Math.min(1, (until - start) / (end - start)) : 1;
}

/** Boards with different hours can both fit at one time. That is one window, not two. */
function joined(found: readonly Found[]): readonly Found[] {
  const merged: Found[] = [];
  for (const next of [...found].sort((a, b) => a.window.start - b.window.start)) {
    const last = merged.at(-1);
    if (last === undefined || last.window.end < next.window.start) {
      merged.push(next);
      continue;
    }
    const end = utcMs(Math.max(next.window.end, last.window.end));
    const better = next.preferred > last.preferred ? next : last;
    merged[merged.length - 1] = { ...better, window: { start: last.window.start, end } };
  }
  return merged;
}

function judged(loaded: Loaded, window: Interval, sources: Sources, group: RuleGroup) {
  const findings = findingsDuring(loaded, window, group, sources);
  return { ...window, id: String(window.start), fits: true, findings };
}

/** The smallest changes that give a match, over all boards (SOLVE-006). */
function* changesFor(
  parts: readonly Part[],
  boards: readonly Board[],
  sources: Sources,
  language: Language,
): Generator<SearchEvent, readonly Suggestion[]> {
  const misses: BoardMiss[] = [];
  for (const { query, positions } of parts) {
    const steps = nearMissesInSteps(query, sources);
    let step = steps.next();
    while (!step.done) {
      yield { kind: "progress", done: 1 };
      step = steps.next();
    }
    misses.push(
      ...step.value.map((miss: NearMiss) => ({ ...miss, board: positions[miss.board] ?? 0 })),
    );
  }
  const fewest = Math.min(...misses.map(({ relax }) => relax.length));
  const smallest = misses.filter(({ relax }) => relax.length === fewest);
  return suggestions(boards, smallest, language).slice(0, MOST_SUGGESTIONS);
}
