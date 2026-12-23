import type { Brand } from "../units/angle.ts";
import { type Interval, interval, type UtcMs } from "../units/instant.ts";

/** Half-open intervals in order. None is empty, and between two of them there is always a gap. */
export type Windows = Brand<readonly Interval[], "Windows">;

export const NO_WINDOWS = [] as readonly Interval[] as Windows;

/** Takes intervals in any order. Those that touch or overlap become one. */
export function windowsOf(intervals: readonly Interval[]): Windows {
  const sorted = [...intervals].sort((a, b) => a.start - b.start);
  const merged: Interval[] = [];
  for (const next of sorted) append(merged, next.start, next.end);
  return merged as readonly Interval[] as Windows;
}

export function union(a: Windows, b: Windows): Windows {
  if (a.length === 0) return b;
  if (b.length === 0) return a;
  const merged: Interval[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    const left = a[i];
    const right = b[j];
    const next = right === undefined || (left && left.start <= right.start) ? left : right;
    if (next === undefined) break;
    if (next === left) i++;
    else j++;
    append(merged, next.start, next.end);
  }
  return merged as readonly Interval[] as Windows;
}

export function intersection(a: Windows, b: Windows): Windows {
  const shared: Interval[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    const left = a[i] as Interval;
    const right = b[j] as Interval;
    const start = Math.max(left.start, right.start) as UtcMs;
    const end = Math.min(left.end, right.end) as UtcMs;
    if (start < end) shared.push({ start, end });
    if (left.end <= right.end) i++;
    else j++;
  }
  return shared as readonly Interval[] as Windows;
}

/** The parts of `within` that `windows` does not cover. */
export function complement(windows: Windows, within: Windows): Windows {
  const left: Interval[] = [];
  let j = 0;
  for (const { start, end } of within) {
    let at = start;
    while (j < windows.length && (windows[j] as Interval).end <= at) j++;
    for (let k = j; at < end; k++) {
      const next = windows[k];
      if (next === undefined || next.start >= end) {
        left.push({ start: at, end });
        break;
      }
      if (next.start > at) left.push({ start: at, end: next.start });
      at = next.end;
    }
  }
  return left as readonly Interval[] as Windows;
}

/** Where `count` or more of the lists hold at once. `count` is 1 or more. */
export function atLeast(count: number, lists: readonly Windows[]): Windows {
  const edges = lists
    .flatMap((list) =>
      list.flatMap(({ start, end }) => [
        { at: start, step: 1 },
        { at: end, step: -1 },
      ]),
    )
    .sort((a, b) => a.at - b.at);
  const found: Interval[] = [];
  let holding = 0;
  let since: UtcMs | undefined;
  edges.forEach(({ at, step }, index) => {
    holding += step;
    // Edges at one instant are a single change, so a list may end just as another starts.
    if (edges[index + 1]?.at === at) return;
    if (holding >= count) since ??= at;
    else if (since !== undefined) {
      found.push(interval(since, at));
      since = undefined;
    }
  });
  return found as readonly Interval[] as Windows;
}

export function covers(windows: Windows, at: UtcMs): boolean {
  let low = 0;
  let high = windows.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if ((windows[middle] as Interval).end <= at) low = middle + 1;
    else high = middle;
  }
  const candidate = windows[low];
  return candidate !== undefined && candidate.start <= at;
}

/** Adds to the end of a sorted list, joining what touches. */
export function append(list: Interval[], start: UtcMs, end: UtcMs): void {
  const last = list[list.length - 1];
  if (last === undefined || last.end < start) list.push({ start, end });
  else if (last.end < end) list[list.length - 1] = { start: last.start, end };
}
