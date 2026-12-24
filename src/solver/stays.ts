import { arcFrom, FULL_CIRCLE_MAS, type Mas, wrapMas } from "../units/angle.ts";
import { firstInstant, type UtcMs } from "../units/instant.ts";

// Finds how long something in the sky keeps one value, such as the sign of a planet.
// Between two turns a body moves one way only. So its position at both ends of such a stretch
// names every border it crosses, and none is missed, however short the visit (SOLVE-003).

/** The circle cut into parts. Neighbouring parts may have the same value, as in D10. */
export interface Division {
  /** Where each part starts, in rising order. The last part runs on to the first border. */
  readonly borders: readonly Mas[];
  readonly values: readonly number[];
}

export function divisionOf(borders: readonly Mas[], valueFrom: (start: Mas) => number): Division {
  return { borders, values: borders.map(valueFrom) };
}

/** How a longitude changes. Times are whole milliseconds. */
export interface Motion {
  /** In milliarcseconds before rounding down. Whole turns may be left in. */
  readonly longitudeAt: (at: number) => number;
  /** A stretch in which it turns once at most and moves less than half a circle. */
  readonly step: number;
  /** How far to look on each side to see which way it goes. Left out if it never turns. */
  readonly driftAt?: (at: number) => number;
}

/** Value `values[i]` holds from `times[i]` until the next time, and the last one until `end`. */
export interface Stays {
  readonly times: Float64Array;
  readonly values: Uint8Array;
  readonly end: number;
}

/** Every stay from `start` up to `end`. */
export function staysBetween(
  motion: Motion,
  division: Division,
  start: number,
  end: number,
): Stays {
  const list = new StayList();
  const last = end - 1;
  let at = start;
  let longitude = Math.floor(motion.longitudeAt(at));
  let part = partAt(division, wrapMas(longitude));
  list.add(at, division.values[part] as number);

  // Follows the body to `to`. It must not turn on the way.
  const follow = (to: number): void => {
    const there = Math.floor(motion.longitudeAt(to));
    const moved = shortestArc(longitude, there);
    const here = wrapMas(longitude);
    let from = at;
    let passed = 0;
    while (moved !== 0) {
      const next = neighbour(division, part, moved > 0);
      const needed =
        moved > 0
          ? arcFrom(here, division.borders[next] as Mas)
          : arcFrom(division.borders[part] as Mas, here) + 1;
      // With few borders the next one can be the first one again, a full circle on.
      if (needed > Math.abs(moved) || needed <= passed) break;
      passed = needed;
      part = next;
      const value = division.values[part] as number;
      if (value === list.value) continue;
      const signed = moved > 0 ? needed : -needed;
      const entered = firstReaching(motion, longitude, signed, from, to);
      list.add(entered, value);
      // A fast body may cross the next border within the same millisecond.
      from = entered - 1;
    }
    at = to;
    longitude = there;
  };

  const { driftAt } = motion;
  let drift = driftAt?.(at) ?? 0;
  while (at < last) {
    const next = Math.min(at + motion.step, last);
    const nextDrift = driftAt?.(next) ?? 0;
    if (driftAt && drift * nextDrift < 0) follow(turnBetween(motion, driftAt, at, next, drift));
    follow(next);
    drift = nextDrift;
  }
  return list.finish(end);
}

/** Stays of a yes or no that changes at most once in a step. */
export function flipsBetween(
  valueAt: (at: number) => number,
  step: number,
  start: number,
  end: number,
): Stays {
  const list = new StayList();
  let at = start;
  list.add(at, valueAt(at));
  while (at < end - 1) {
    const next = Math.min(at + step, end - 1);
    if (valueAt(next) !== list.value) {
      const before = list.value;
      const change = firstInstant((t) => valueAt(t) !== before, at as UtcMs, next as UtcMs);
      list.add(change, valueAt(change));
    }
    at = next;
  }
  return list.finish(end);
}

class StayList {
  private readonly times: number[] = [];
  private readonly values: number[] = [];

  get value(): number | undefined {
    return this.values[this.values.length - 1];
  }

  add(at: number, value: number): void {
    if (this.times[this.times.length - 1] === at) {
      // The value before it lasted no time at all.
      this.times.pop();
      this.values.pop();
    }
    if (this.value === value) return;
    this.times.push(at);
    this.values.push(value);
  }

  finish(end: number): Stays {
    return { times: Float64Array.from(this.times), values: Uint8Array.from(this.values), end };
  }
}

/**
 * The first millisecond in (`before`, `after`] at which the body has moved `needed` or more from
 * `origin`; negative means backward. It has not at `before`, it has at `after`, and it moves one
 * way only. Slow twin: `firstInstant`. Interpolating needs about 6 looks instead of 30.
 */
function firstReaching(
  motion: Motion,
  origin: number,
  needed: number,
  before: number,
  after: number,
): number {
  const forward = needed > 0;
  // Going backward, a border is passed as soon as the exact value is below it.
  const target = forward ? needed : needed + 1;
  let low = before;
  let high = after;
  // How far the exact value is from the border at both ends. These only guide the guesses.
  let atLow = shortestArc(origin, motion.longitudeAt(low)) - target;
  let atHigh = shortestArc(origin, motion.longitudeAt(high)) - target;
  let side = 0;
  for (let looks = 0; high - low > 1; looks++) {
    const slope = atHigh - atLow;
    const guess =
      looks < MAX_GUESSES && slope !== 0 ? low - ((high - low) * atLow) / slope : (low + high) / 2;
    const middle = Math.min(Math.max(Math.round(guess), low + 1), high - 1);
    const longitude = motion.longitudeAt(middle);
    // Decided on whole milliarcseconds, exactly as the evaluator does.
    const moved = shortestArc(origin, Math.floor(longitude));
    // Halving the end that stays put keeps the guesses from creeping up on one side.
    if (forward ? moved >= needed : moved <= needed) {
      high = middle;
      atHigh = shortestArc(origin, longitude) - target;
      if (side > 0) atLow /= 2;
      side = 1;
    } else {
      low = middle;
      atLow = shortestArc(origin, longitude) - target;
      if (side < 0) atHigh /= 2;
      side = -1;
    }
  }
  return high;
}

/** After this many guesses plain halving takes over, so the search always ends. */
const MAX_GUESSES = 24;

/** The millisecond at which the body is furthest along before it goes the other way. */
function turnBetween(
  { longitudeAt }: Motion,
  driftAt: (at: number) => number,
  before: number,
  after: number,
  drift: number,
): number {
  let low = before;
  let high = after;
  while (high - low > 1) {
    const middle = Math.floor((low + high) / 2);
    if (driftAt(middle) * drift > 0) low = middle;
    else high = middle;
  }
  // The turn lies between these two. Only the further one may touch the next border.
  return shortestArc(longitudeAt(low), longitudeAt(high)) * drift > 0 ? high : low;
}

function neighbour({ borders }: Division, part: number, forward: boolean): number {
  if (forward) return part + 1 === borders.length ? 0 : part + 1;
  return part === 0 ? borders.length - 1 : part - 1;
}

export function partAt({ borders }: Division, longitude: Mas): number {
  let low = 0;
  let high = borders.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if ((borders[middle] as number) <= longitude) low = middle + 1;
    else high = middle;
  }
  return low === 0 ? borders.length - 1 : low - 1;
}

/** From −180° to 180°. Negative means `to` is behind `from`. Neither has to be wrapped. */
export function shortestArc(from: number, to: number): number {
  const difference = to - from;
  return difference - FULL_CIRCLE_MAS * Math.round(difference / FULL_CIRCLE_MAS);
}
