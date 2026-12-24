import { firstInstant, type UtcMs, utcMs } from "../units/instant.ts";

/** Enough for the smooth curves here. More steps would only repeat the last guess. */
const MOST_GUESSES = 8;

/**
 * The first millisecond at which a rising value is 0 or more. It must be negative at `before`, 0
 * or more at `after`, and pass zero once between them.
 *
 * This is the fast twin of `firstInstant`: same answer, far fewer calls. It guesses along a
 * straight line, then widens from the best guess until the crossing is between two instants. A bad
 * guess costs time but never changes the answer.
 */
export function firstZero(value: (at: UtcMs) => number, before: UtcMs, after: UtcMs): UtcMs {
  let low: number = before;
  let high: number = after;
  const look = (at: number): number => {
    const found = value(utcMs(at));
    if (found < 0) low = Math.max(low, at);
    else high = Math.min(high, at);
    return found;
  };

  let [older, olderValue] = [low, look(before)];
  let [newer, newerValue] = [high, look(after)];
  if (olderValue >= 0 || newerValue < 0) throw new RangeError("the change is not bracketed");

  for (let i = 0; i < MOST_GUESSES; i++) {
    const slope = (newerValue - olderValue) / (newer - older);
    // Counted from `low`, so that it can never be −0.
    const guess = low + Math.round(newer - newerValue / slope - low);
    if (!(guess > low && guess < high)) break;
    [older, olderValue] = [newer, newerValue];
    [newer, newerValue] = [guess, look(guess)];
  }

  const forward = newerValue < 0;
  for (let step = 1; ; step *= 2) {
    const next = newer + (forward ? step : -step);
    if (next <= low || next >= high) break;
    if (look(next) < 0 !== forward) break;
  }
  if (high - low === 1) return utcMs(high);
  return firstInstant((at) => value(at) >= 0, utcMs(low), utcMs(high));
}
