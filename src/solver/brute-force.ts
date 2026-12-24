import { type Condition, evaluate, type Moment } from "../rules/index.ts";
import type { Interval, UtcMs } from "../units/instant.ts";
import { append, type Windows } from "./windows.ts";

/**
 * The slow twin of `windowsWhere` (SOLVE-002): judges the condition at one instant after another
 * with the evaluator that explains charts. `moments` holds every millisecond from `start` on.
 */
export function bruteForceWindows(
  condition: Condition,
  start: UtcMs,
  moments: readonly Moment[],
): Windows {
  const found: Interval[] = [];
  moments.forEach((moment, index) => {
    if (!evaluate(condition, moment).holds) return;
    append(found, (start + index) as UtcMs, (start + index + 1) as UtcMs);
  });
  return found as readonly Interval[] as Windows;
}
