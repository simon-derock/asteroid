import { type Condition, type Leaf, type LeafTest, leafTest, needsPlace } from "../rules/index.ts";
import type { House, Sign } from "../units/angle.ts";
import { type FactReader, readAll, readerOf, type SearchSources } from "./readers.ts";
import { type Query, stepsOf } from "./search.ts";
import { windowsWhere } from "./solve.ts";
import { atLeast, complement, NO_WINDOWS, union, type Windows } from "./windows.ts";

/** One smallest set of conditions that stands in the way (SOLVE-006). */
export interface NearMiss {
  /** Which of the boards. */
  readonly board: number;
  /** Positions in that board's `must`. */
  readonly relax: readonly number[];
  /** How many windows there are without them. */
  readonly windows: number;
  /** The same conditions with another value, most windows first. */
  readonly changes: readonly Change[];
}

export interface Change {
  /** One new condition for each position in `relax`. */
  readonly to: readonly Condition[];
  readonly windows: number;
}

/** With more pieces to move at once, a list of every new place would help nobody. */
const MOST_CHANGED = 2;

export function nearMisses(query: Query, sources: SearchSources): readonly NearMiss[] {
  const steps = nearMissesInSteps(query, sources);
  let step = steps.next();
  while (!step.done) step = steps.next();
  return step.value;
}

/** Empty when the search already has a match. Yields after each step, like `searchInSteps`. */
export function* nearMissesInSteps(
  query: Query,
  sources: SearchSources,
): Generator<void, readonly NearMiss[]> {
  const boards = query.boards.map(({ must }, index) => new Board(index, must, sources));
  /** The fewest conditions in the way so far, on any board. */
  let fewest = Math.max(...boards.map((board) => board.size));
  for (const { windows } of stepsOf(query, sources)) {
    for (const board of boards) fewest = Math.min(fewest, board.look(windows, fewest));
    if (fewest === 0) return [];
    yield;
  }
  return boards
    .flatMap((board) => board.misses(fewest))
    .sort((a, b) => b.windows - a.windows || a.board - b.board || inOrder(a.relax, b.relax));
}

/** Follows one board and remembers its smallest sets of conditions in the way. */
class Board {
  readonly size: number;
  private readonly index: number;
  private readonly must: readonly Condition[];
  private readonly sources: SearchSources;
  private fewest: number;
  private sets = new Map<string, Blocking>();

  constructor(index: number, must: readonly Condition[], sources: SearchSources) {
    this.index = index;
    this.must = must;
    this.sources = sources;
    this.size = must.length;
    this.fewest = must.length;
  }

  /**
   * Returns the fewest conditions in the way within these windows, or `limit` if no fewer.
   * Conditions that need a place are looked at only where few enough others are in the way.
   */
  look(within: Windows, limit: number): number {
    const { must, sources, size: total } = this;
    const lists = must.map((condition) =>
      needsPlace(condition) ? NO_WINDOWS : windowsWhere(condition, within, sources),
    );
    const anywhere = lists.filter((_, i) => !needsPlace(must[i] as Condition));
    let open = NO_WINDOWS;
    for (let size = 0; size <= Math.min(limit, total); size++) {
      const enough = anywhere.length - size;
      const wider = enough > 0 ? atLeast(enough, anywhere) : within;
      const added = complement(open, wider);
      must.forEach((condition, i) => {
        if (!needsPlace(condition)) return;
        lists[i] = union(lists[i] as Windows, windowsWhere(condition, added, sources));
      });
      open = wider;
      const near = size < total ? atLeast(total - size, lists) : within;
      if (near.length === 0) continue;
      this.remember(size, near, lists);
      return size;
    }
    return limit;
  }

  misses(fewest: number): readonly NearMiss[] {
    if (this.fewest !== fewest) return [];
    return [...this.sets.values()].map((set) => set.result(this.index));
  }

  private remember(size: number, near: Windows, lists: readonly Windows[]): void {
    if (size < this.fewest) this.sets.clear();
    this.fewest = size;
    if (size === 0) return;
    const next = lists.map(() => 0);
    for (const { start, end } of near) {
      let at: number = start;
      while (at < end) {
        const relax: number[] = [];
        let until: number = end;
        for (let i = 0; i < lists.length; i++) {
          const list = lists[i] as Windows;
          let j = next[i] as number;
          while (j < list.length && (list[j]?.end as number) <= at) j++;
          next[i] = j;
          const window = list[j];
          const holds = window !== undefined && window.start <= at;
          if (!holds) relax.push(i);
          if (window) until = Math.min(until, holds ? window.end : window.start);
        }
        this.setOf(relax).add(at, until);
        at = until;
      }
    }
  }

  private setOf(relax: readonly number[]): Blocking {
    const key = relax.join();
    let set = this.sets.get(key);
    if (set === undefined) {
      const conditions = relax.map((i) => this.must[i] as Condition);
      set = new Blocking(relax, conditions, this.sources);
      this.sets.set(key, set);
    }
    return set;
  }
}

/** Counts windows handed over in order of time. Pieces that touch are one window. */
class Counter {
  windows = 0;
  private end = Number.NEGATIVE_INFINITY;

  add(start: number, end: number): void {
    if (start !== this.end) this.windows += 1;
    this.end = end;
  }
}

/** Everything else holds in the time given to `add`; only these conditions do not. */
class Blocking {
  private readonly relax: readonly number[];
  private readonly all = new Counter();
  private readonly leaves: readonly ChangeableLeaf[];
  private readonly tests: readonly { test: LeafTest; readers: FactReader[]; values: number[] }[];
  private readonly changes = new Map<string, { counter: Counter; values: readonly number[] }>();

  constructor(relax: readonly number[], conditions: readonly Condition[], sources: SearchSources) {
    const leaves = conditions.filter(isChangeable);
    this.relax = relax;
    this.leaves = leaves.length === relax.length && relax.length <= MOST_CHANGED ? leaves : [];
    this.tests = this.leaves.map((leaf) => {
      const test = leafTest(leaf);
      return { test, readers: test.facts.map((fact) => readerOf(fact, sources)), values: [] };
    });
  }

  add(start: number, end: number): void {
    this.all.add(start, end);
    if (this.tests.length === 0) return;
    let at = start;
    while (at < end) {
      let until = end;
      const found = this.tests.map(({ test, readers, values }) => {
        until = Math.min(until, readAll(readers, values, at, end));
        return test.valueOf(values);
      });
      // A limb without a value cannot be asked for.
      if (!found.includes(0)) this.changeTo(found).add(at, until);
      at = until;
    }
  }

  private changeTo(values: readonly number[]): Counter {
    const key = values.join();
    let change = this.changes.get(key);
    if (change === undefined) {
      change = { counter: new Counter(), values };
      this.changes.set(key, change);
    }
    return change.counter;
  }

  result(board: number): NearMiss {
    const changes = [...this.changes.values()]
      .sort((a, b) => b.counter.windows - a.counter.windows || inOrder(a.values, b.values))
      .map(({ counter, values }) => ({
        to: this.leaves.map((leaf, i) => withValue(leaf, values[i] as number)),
        windows: counter.windows,
      }));
    return { board, relax: this.relax, windows: this.all.windows, changes };
  }
}

/** Conditions that ask for one value out of a circle, so another value can take its place. */
type ChangeableLeaf = Extract<Leaf, { kind: "inSign" | "inHouse" | "panchangam" }>;

function isChangeable(condition: Condition): condition is ChangeableLeaf {
  return ["inSign", "inHouse", "panchangam"].includes(condition.kind);
}

function withValue(leaf: ChangeableLeaf, value: number): Condition {
  switch (leaf.kind) {
    case "inSign":
      return { ...leaf, signs: [value as Sign] };
    case "inHouse":
      return { ...leaf, houses: [value as House] };
    case "panchangam":
      return { ...leaf, oneOf: [value] };
  }
}

function inOrder(a: readonly number[], b: readonly number[]): number {
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    if (a[i] !== b[i]) return (a[i] as number) - (b[i] as number);
  }
  return a.length - b.length;
}
