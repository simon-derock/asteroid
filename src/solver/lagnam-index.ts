import type { Mas } from "../units/angle.ts";
import { firstInstant, type Interval, type UtcMs } from "../units/instant.ts";
import { type Division, type Stays, shortestArc, staysBetween } from "./stays.ts";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** One turn of the Earth against the stars. Source: IERS Conventions, 86,164.0989 seconds. */
const TURN = 86_164_099;
/** In an hour the Lagnam moves less than half a circle anywhere between 60°S and 60°N. */
export const LAGNAM_STEP = HOUR;
/** Filling one takes a few milliseconds even in D9, so a caller can pause between two. */
const BLOCK = 16 * DAY;
/** About 17 bytes each. The oldest blocks go first when there are more. */
const MOST_CHANGES = 1_000_000;

interface Block extends Stays {
  /** The Lagnam at each change, and one millisecond before it. */
  readonly after: Int32Array;
  readonly before: Int32Array;
}

/**
 * Remembers for one place when the Lagnam changes sign. Outside the polar circles every border of
 * the circle rises once in each turn of the Earth, always in the same order. So after one turn
 * has been searched, every later change is known to within milliseconds and only has to be
 * corrected. Slow twin: `staysBetween`.
 */
export class LagnamIndex {
  private readonly lagnamAt: (at: UtcMs) => Mas;
  private readonly range: Interval;
  private readonly pace: number;
  private readonly length: number;
  private readonly mostChanges: number;
  private readonly blocks = new Map<number, Map<string, Block>>();
  private changes = 0;

  constructor(
    lagnamAt: (at: UtcMs) => Mas,
    range: Interval,
    pace: number,
    mostChanges = MOST_CHANGES,
  ) {
    this.mostChanges = mostChanges;
    this.lagnamAt = lagnamAt;
    this.range = range;
    this.pace = pace;
    this.length = Math.max(1, Math.round(BLOCK / pace));
  }

  blockOf(at: number): number {
    return Math.floor((at - this.range.start) / this.length);
  }

  /** How much of each block these windows fill, from 0 to 1. */
  coverage(windows: readonly Interval[]): ReadonlyMap<number, number> {
    const covered = new Map<number, number>();
    for (const { start, end } of windows) {
      for (let at: number = start; at < end; ) {
        const number = this.blockOf(at);
        const next = Math.min(this.range.start + (number + 1) * this.length, end);
        covered.set(number, (covered.get(number) ?? 0) + (next - at) / this.length);
        at = next;
      }
    }
    return covered;
  }

  /** The stays of the block that holds `at`. `key` names the division. */
  staysAt(key: string, division: Division, at: number): Stays {
    const number = this.blockOf(at);
    const known = this.blocks.get(number)?.get(key);
    if (known !== undefined) return known;
    const start = this.range.start + number * this.length;
    const end = Math.min(start + this.length, this.range.end);
    const block = this.fill(division, start, end);
    this.keep(number, key, block);
    return block;
  }

  /** The same as `lagnamAt`, but without work at the changes that are already known. */
  longitudeAt(at: number): Mas {
    for (const { times, after, before } of this.blocks.get(this.blockOf(at))?.values() ?? []) {
      let low = 0;
      let high = times.length;
      while (low < high) {
        const middle = (low + high) >> 1;
        if ((times[middle] as number) < at) low = middle + 1;
        else high = middle;
      }
      if (low === 0) continue;
      if (times[low] === at) return after[low] as Mas;
      if (times[low] === at + 1) return before[low] as Mas;
    }
    return this.lagnamAt(at as UtcMs);
  }

  private keep(number: number, key: string, block: Block): void {
    let together = this.blocks.get(number);
    if (together === undefined) {
      together = new Map();
      this.blocks.set(number, together);
    }
    together.set(key, block);
    this.changes += block.times.length;
    for (const [oldest, blocks] of this.blocks) {
      if (this.changes <= this.mostChanges || oldest === number) break;
      for (const { times } of blocks.values()) this.changes -= times.length;
      this.blocks.delete(oldest);
    }
  }

  private fill(division: Division, start: number, end: number): Block {
    const look = (at: number): Mas => this.lagnamAt(at as UtcMs);
    const step = Math.max(1, Math.round(LAGNAM_STEP / this.pace));
    const search = (until: number): Stays =>
      staysBetween({ longitudeAt: look, step }, division, start, until);
    const turn = TURN / this.pace;
    const first = search(Math.min(Math.ceil(start + 1.1 * turn), end));
    const borders = changingBorders(division);
    const each = borders.length;
    // No change at all, too short for a whole turn, or two changes in one millisecond. And at the
    // end of the sky a prediction could look past it.
    const isLast = end === this.range.end;
    if (each === 0 || isLast || first.end === end || first.times.length <= each) {
      return this.withLongitudes(search(end));
    }

    const times = Array.from(first.times.slice(0, each + 1));
    const values = Array.from(first.values.slice(0, each + 1));
    const origin = look(start);
    // The changes come in the order of the borders, beginning with the first one ahead.
    const ahead = borders.findIndex(({ at }) => at > origin);
    const order = borders.map((_, i) => borders[(Math.max(ahead, 0) + i) % each] as Border);
    const probe = Math.max(1, Math.round(60_000 / this.pace));
    const speeds = order.map((_, i) => {
      const at = times[i + 1] as number;
      return shortestArc(look(at), look(at + probe)) / probe;
    });
    const after = [0];
    const before = [0];
    for (let i = 1; i <= each; i++) {
      after.push(look(times[i] as number));
      before.push(look((times[i] as number) - 1));
    }
    for (let next = each + 1; ; next++) {
      const which = (next - 1) % each;
      const { at: border, value } = order[which] as Border;
      const last = times[next - each] as number;
      const earlier = next > 2 * each ? (times[next - 2 * each] as number) : last - turn;
      const guess = Math.round(last + (last - earlier));
      const rise = risingNear(look, border, guess, speeds[which] as number, last, turn);
      if (rise.at >= end) break;
      times.push(rise.at);
      values.push(value);
      after.push(rise.after);
      before.push(rise.before);
    }
    return {
      times: Float64Array.from(times),
      values: Uint8Array.from(values),
      after: Int32Array.from(after),
      before: Int32Array.from(before),
      end,
    };
  }

  private withLongitudes(stays: Stays): Block {
    const changes = Array.from(stays.times).slice(1);
    return {
      ...stays,
      after: Int32Array.of(0, ...changes.map((at) => this.lagnamAt(at as UtcMs))),
      before: Int32Array.of(0, ...changes.map((at) => this.lagnamAt((at - 1) as UtcMs))),
    };
  }
}

interface Border {
  readonly at: Mas;
  readonly value: number;
}

/** The borders at which the value really changes, in rising order. */
function changingBorders({ borders, values }: Division): readonly Border[] {
  return borders.flatMap((at, i) => {
    const value = values[i] as number;
    return value === values.at(i - 1) ? [] : [{ at, value }];
  });
}

/** The first millisecond at which the border has risen, from a guess that is close already. */
function risingNear(
  look: (at: number) => Mas,
  border: Mas,
  guess: number,
  speed: number,
  last: number,
  turn: number,
): { readonly at: number; readonly after: number; readonly before: number } {
  const past = (longitude: Mas): number => shortestArc(border, longitude);
  let at = guess;
  let here = look(at);
  for (let looks = 0; looks < MOST_LOOKS; looks++) {
    const off = past(here);
    if (off < 0) {
      at += Math.max(1, Math.ceil(-off / speed));
      here = look(at);
      continue;
    }
    const back = Math.floor(off / speed);
    if (back > 1) {
      at -= back;
      here = look(at);
      continue;
    }
    // Close enough to go one by one. Rounding may put the last step a little over the speed.
    const before = look(at - 1);
    if (past(before) < 0) return { at, after: here, before };
    at -= 1;
    here = before;
  }
  // Never seen, but a wrong guess must not become a wrong time.
  const risen = (when: UtcMs): boolean => past(look(when)) >= 0;
  const reach = Math.floor(turn / 12);
  const near = Math.round(last + turn);
  const found = firstInstant(risen, (near - reach) as UtcMs, (near + reach) as UtcMs);
  return { at: found, after: look(found), before: look(found - 1) };
}

const MOST_LOOKS = 12;
