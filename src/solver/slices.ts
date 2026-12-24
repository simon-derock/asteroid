import type { Interval, UtcMs } from "../units/instant.ts";
import type { Windows } from "./windows.ts";

/** The windows of one stretch of time, cut off at its end. */
export interface Slice {
  readonly windows: Windows;
  readonly end: UtcMs;
}

/**
 * Cuts the time to search into stretches of at most `length`, and skips the empty ones.
 * With `growth` 2 each stretch may be twice as long as the last, for a search that stops at the
 * first match: it finds an early one at once and still gets through 200 years in a few steps.
 */
export function* slicesOf(
  within: Windows,
  length: number,
  growth: 1 | 2 = 1,
): Generator<Slice, void> {
  let span = length;
  let next = 0;
  let from = within[0]?.start;
  while (from !== undefined) {
    const end = (from + span) as UtcMs;
    span *= growth;
    const cut: Interval[] = [];
    let window = within[next];
    while (window !== undefined && window.start < end) {
      const start = Math.max(window.start, from) as UtcMs;
      cut.push({ start, end: Math.min(window.end, end) as UtcMs });
      if (window.end > end) break;
      next += 1;
      window = within[next];
    }
    yield { windows: cut as readonly Interval[] as Windows, end };
    from = window && (Math.max(window.start, end) as UtcMs);
  }
}
