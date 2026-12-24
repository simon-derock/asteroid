import type { Sky } from "../ephemeris/sky.ts";
import { DEGREE_MAS, FULL_CIRCLE_MAS, wrapMas } from "../units/angle.ts";
import { type Interval, type UtcMs, utcMs } from "../units/instant.ts";
import { firstZero } from "./first-zero.ts";

/** An angle that always grows, cut into equal parts. Every limb and the Tamil month is one. */
export interface GrowingAngle {
  /** In milliarcseconds before rounding, give or take whole turns. */
  readonly exactAt: (sky: Sky, at: UtcMs) => number;
  readonly partMas: number;
  /** Degrees a day that the angle never falls below or goes above. */
  readonly slowest: number;
  readonly fastest: number;
}

/** One part of a growing angle. `index` counts from 0. */
export interface Part extends Interval {
  readonly index: number;
}

const DAY_MS = 86_400_000;

/** The angle is rounded once, after it is put together, so a part starts at its exact border. */
export function partIndexAt(sky: Sky, angle: GrowingAngle, at: UtcMs): number {
  return Math.floor(wrapMas(angle.exactAt(sky, at)) / angle.partMas);
}

/** The start of the part that holds at `at`, for when its end does not matter. */
export function partStartAt(sky: Sky, angle: GrowingAngle, at: UtcMs): Omit<Part, "end"> {
  const index = partIndexAt(sky, angle, at);
  return { index, start: startOf(sky, angle, index, at) };
}

export function partAt(sky: Sky, angle: GrowingAngle, at: UtcMs): Part {
  const { index, start } = partStartAt(sky, angle, at);
  return { index, start, end: endOf(sky, angle, index, at) };
}

// The angle is `arc` away from a border, and its speed stays between two known limits. So it
// reaches the border no sooner than arc / fastest and no later than arc / slowest. Other borders
// are at least a whole part further, and the search is for one border by name, so it can neither
// skip a part nor stop at the wrong one. A speed outside the limits makes `firstZero` throw
// instead of giving a wrong time. The angle is rounded down here, so the true arc is up to 1 mas
// shorter ahead and up to 1 mas longer behind; for the Sun that is worth 24 ms.

function endOf(sky: Sky, angle: GrowingAngle, index: number, at: UtcMs): UtcMs {
  const border = (index + 1) * angle.partMas;
  const arc = border - wrapMas(angle.exactAt(sky, at));
  const soonest = at + msToCover(arc - 1, angle.fastest);
  const latest = at + msToCover(arc, angle.slowest) + 1;
  return borderBetween(sky, angle, border, soonest, latest);
}

function startOf(sky: Sky, angle: GrowingAngle, index: number, at: UtcMs): UtcMs {
  const border = index * angle.partMas;
  const arc = wrapMas(angle.exactAt(sky, at)) - border;
  const earliest = at - msToCover(arc + 1, angle.slowest) - 1;
  const latest = at - msToCover(arc, angle.fastest);
  return borderBetween(sky, angle, border, earliest, latest);
}

function borderBetween(
  sky: Sky,
  angle: GrowingAngle,
  border: number,
  before: number,
  after: number,
): UtcMs {
  // How far past the border the angle is, negative before it, in whole milliarcseconds.
  const past = (at: UtcMs) =>
    wrapMas(angle.exactAt(sky, at) - border + FULL_CIRCLE_MAS / 2) - FULL_CIRCLE_MAS / 2;
  return firstZero(
    past,
    utcMs(Math.max(before, sky.range.start)),
    utcMs(Math.min(after, sky.range.end - 1)),
  );
}

function msToCover(mas: number, degreesPerDay: number): number {
  return Math.floor((mas / (degreesPerDay * DEGREE_MAS)) * DAY_MS);
}

/** Every part that holds during an interval, in order and at its full length. */
export function partsDuring(sky: Sky, angle: GrowingAngle, during: Interval): Part[] {
  const count = FULL_CIRCLE_MAS / angle.partMas;
  let part = partAt(sky, angle, during.start);
  const parts = [part];
  while (part.end < during.end) {
    // The end of one part is the first millisecond of the next, so none can be stepped over.
    const index = (part.index + 1) % count;
    part = { index, start: part.end, end: endOf(sky, angle, index, part.end) };
    parts.push(part);
  }
  return parts;
}
