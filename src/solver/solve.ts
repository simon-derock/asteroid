import type { Body } from "../ephemeris/sky.ts";
import {
  type Condition,
  type Fact,
  factNeedsPlace,
  type LeafTest,
  leafTest,
  leavesOf,
  needsPlace,
} from "../rules/index.ts";
import type { Interval, UtcMs } from "../units/instant.ts";
import { type FactReader, readerOf, type SearchSources } from "./readers.ts";
import { append, atLeast, complement, NO_WINDOWS, union, type Windows } from "./windows.ts";

/** The parts of `within` in which the condition holds, with exact edges (SOLVE-001, SOLVE-004). */
export function windowsWhere(
  condition: Condition,
  within: Windows,
  sources: SearchSources,
): Windows {
  if (within.length === 0) return NO_WINDOWS;
  switch (condition.kind) {
    case "all": {
      // Each part only looks at what the parts before it left over.
      let left = within;
      for (const part of cheapestFirst(condition.of)) left = windowsWhere(part, left, sources);
      return left;
    }
    case "any": {
      let found = NO_WINDOWS;
      let left = within;
      for (const part of cheapestFirst(condition.of)) {
        const more = windowsWhere(part, left, sources);
        found = union(found, more);
        left = complement(more, left);
      }
      return found;
    }
    case "not":
      return complement(windowsWhere(condition.of, within, sources), within);
    case "atLeast":
      return windowsWithEnough(condition.of, condition.count, within, sources);
    default:
      return windowsOfTest(leafTest(condition), within, sources);
  }
}

/** Looks at the parts that need a place only where they can still change the answer. */
function windowsWithEnough(
  parts: readonly Condition[],
  count: number,
  within: Windows,
  sources: SearchSources,
): Windows {
  const anywhere = parts.filter((part) => !needsPlace(part));
  const local = parts.filter(needsPlace);
  const lists = anywhere.map((part) => windowsWhere(part, within, sources));
  if (local.length === 0) return atLeast(count, lists);
  const possible = count > local.length ? atLeast(count - local.length, lists) : within;
  const open = complement(atLeast(count, lists), possible);
  return atLeast(count, [...lists, ...local.map((part) => windowsWhere(part, open, sources))]);
}

/** Moves through all facts of one leaf at once and asks again whenever any of them changes. */
export function windowsOfTest(test: LeafTest, within: Windows, sources: SearchSources): Windows {
  const readers = test.facts.map((fact) => readerOf(fact, sources));
  const values = readers.map(() => 0);
  const found: Interval[] = [];
  for (const { start, end } of within) {
    let at: number = start;
    while (at < end) {
      const next = readAll(readers, values, at, end);
      if (test.accepts[test.valueOf(values)] === true) append(found, at as UtcMs, next as UtcMs);
      at = next;
    }
  }
  return found as readonly Interval[] as Windows;
}

/** Fills `values` for `at` and returns how long all of them hold, up to `limit`. */
export function readAll(
  readers: readonly FactReader[],
  values: number[],
  at: number,
  limit: number,
): number {
  let until = limit;
  for (let i = 0; i < readers.length; i++) {
    const reader = readers[i] as FactReader;
    reader.seek(at, limit);
    values[i] = reader.value;
    if (reader.until < until) until = reader.until;
  }
  return until;
}

/** Slow bodies first: they leave the fewest and longest windows for the fast ones. */
const COST: Readonly<Record<Body, number>> = {
  saturn: 1,
  rahu: 2,
  ketu: 2,
  jupiter: 3,
  mars: 4,
  sun: 5,
  venus: 6,
  mercury: 7,
  moon: 8,
};
const LIMB_COST = 9;
/** The Lagnam and sunrise come last, inside the windows that remain (SOLVE-005). */
const PLACE_COST = 10;

function cheapestFirst(conditions: readonly Condition[]): readonly Condition[] {
  // Sorting keeps the given order between equals, so the work is the same every time.
  return [...conditions].sort((a, b) => costOf(a) - costOf(b));
}

function costOf(condition: Condition): number {
  return Math.max(...leavesOf(condition).flatMap((leaf) => leafTest(leaf).facts.map(factCost)));
}

function factCost(fact: Fact): number {
  if (factNeedsPlace(fact)) return PLACE_COST;
  return fact.kind === "limb" || fact.body === "lagnam" ? LIMB_COST : COST[fact.body];
}
