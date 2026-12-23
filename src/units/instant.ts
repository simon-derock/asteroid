import type { Brand } from "./angle.ts";

/** Whole milliseconds of UTC since 1970-01-01, ignoring leap seconds (NUM-003). */
export type UtcMs = Brand<number, "UtcMs">;

/** Includes `start` and excludes `end` (NUM-002). */
export interface Interval {
  readonly start: UtcMs;
  readonly end: UtcMs;
}

export function utcMs(value: number): UtcMs {
  if (!Number.isSafeInteger(value)) throw new RangeError(`not an instant: ${value}`);
  return value as UtcMs;
}

export function interval(start: UtcMs, end: UtcMs): Interval {
  if (end <= start) throw new RangeError(`empty interval: ${start} to ${end}`);
  return { start, end };
}

/**
 * The first millisecond at which `happened` is true.
 * It must be false at `before`, true at `after`, and change only once between them.
 */
export function firstInstant(happened: (at: UtcMs) => boolean, before: UtcMs, after: UtcMs): UtcMs {
  if (happened(before) || !happened(after)) throw new RangeError("the change is not bracketed");
  let low: number = before;
  let high: number = after;
  while (high - low > 1) {
    const middle = Math.floor((low + high) / 2);
    if (happened(middle as UtcMs)) high = middle;
    else low = middle;
  }
  return high as UtcMs;
}
