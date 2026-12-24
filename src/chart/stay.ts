import type { Body, Sky } from "../ephemeris/sky.ts";
import { arcFrom, DEGREE_MAS, type Sign, wrapMas } from "../units/angle.ts";
import { firstInstant, type UtcMs, utcMs } from "../units/instant.ts";
import type { Place } from "../units/place.ts";
import { lagnamAt, risingLongitude } from "./lagnam.ts";
import { type Arc, holdingArc, type Varga, vargaSign } from "./varga.ts";

/** `changes`: the sign changes here. `rangeEnds`: the positions end here, so the edge is unknown. */
export interface StayEdge {
  readonly kind: "changes" | "rangeEnds";
  readonly at: UtcMs;
}

/** The unbroken time `[from, until)` around an instant during which a sign stays the same. */
export interface Stay {
  readonly sign: Sign;
  readonly from: StayEdge;
  readonly until: StayEdge;
}

export type LagnamStay =
  { readonly kind: "rising"; readonly stay: Stay } | { readonly kind: "polar" };

const DAY_MS = 86_400_000;

/**
 * How long the Lagnam keeps its sign in a chart (CHART-004).
 *
 * Outside the polar circles the Lagnam only moves forward, by more than 90° and less than one turn
 * in 12 hours, and no stay is wider than 30°. So each edge is one single change inside 12 hours, and
 * halving that time finds it. Nothing is stepped over.
 */
export function lagnamStay(sky: Sky, place: Place, varga: Varga, at: UtcMs): LagnamStay {
  const lagnam = lagnamAt(sky, place, at);
  if (lagnam.kind === "polar") return lagnam;
  const { longitude } = lagnam;
  const arc = holdingArc(varga, longitude);
  const rising = (t: UtcMs) => risingLongitude(sky.orientation(t), place);

  const entered = (t: UtcMs) => arcFrom(rising(t), longitude) <= longitude - arc.start;
  const earliest = utcMs(Math.max(at - DAY_MS / 2, sky.range.start));
  const from: StayEdge = entered(earliest)
    ? { kind: "rangeEnds", at: sky.range.start }
    : { kind: "changes", at: firstInstant(entered, earliest, at) };

  const left = (t: UtcMs) => arcFrom(longitude, rising(t)) >= arc.end - longitude;
  const latest = utcMs(Math.min(at + DAY_MS / 2, sky.range.end - 1));
  const until: StayEdge = left(latest)
    ? { kind: "changes", at: firstInstant(left, at, latest) }
    : { kind: "rangeEnds", at: sky.range.end };

  return { kind: "rising", stay: { sign: vargaSign(varga, longitude), from, until } };
}

/** How long a body keeps its sign in a chart (CHART-004). It may leave on the side it came from. */
export function bodyStay(sky: Sky, body: Body, varga: Varga, at: UtcMs): Stay {
  const longitude = sky.siderealLongitude(body, at);
  const arc = holdingArc(varga, longitude);
  return {
    sign: vargaSign(varga, longitude),
    from: bodyEdge(sky, body, arc, at, -1),
    until: bodyEdge(sky, body, arc, at, 1),
  };
}

// No body's longitude speeds up or slows down faster than this, in mas per day². Largest second
// difference in DE440s, 1900 to 2099: Moon 0.514°, Mercury 0.199°, all others below 0.05° per day².
const MAX_ACCELERATION = 1 * DEGREE_MAS;

// How far positions may stray from such a smooth curve, in mas: 0.1″ at each end of a step
// (EPH-002), and 0.05″ for the corner in light deflection at the edge of the Sun's disc.
const ROUGHNESS_MAS = 250;
// Roughness is ignored in steps up to this long. All that can hide in them is an exit made by such
// an error, less than a minute long and less deep than the data is accurate.
const FINE_STEP_MS = 60_000;

// Longer steps never pass: in 10 days the stray is 12.5°, and no border is further away than 15°.
// The Moon moves less than half a turn in this time, so no step can hide a full turn.
const LONGEST_STEP_MS = 10 * DAY_MS;

/**
 * Walks from `at` to the first millisecond outside the arc.
 *
 * Between two instants a curve strays from its straight chord by at most acceleration × time² / 8.
 * A step is taken only if both its ends are inside the arc by more than that; otherwise it is
 * halved, down to a single millisecond. So a short exit is found, not stepped over, even when a
 * planet turns back just past a border.
 */
function bodyEdge(sky: Sky, body: Body, arc: Arc, at: UtcMs, direction: 1 | -1): StayEdge {
  const last = direction === 1 ? sky.range.end - 1 : sky.range.start;
  let here = at;
  let room = roomInside(sky, body, arc, here);
  let step = LONGEST_STEP_MS;
  while (here !== last) {
    const size = Math.min(step, Math.abs(last - here));
    const next = utcMs(here + direction * size);
    const nextRoom = roomInside(sky, body, arc, next);
    if (Math.min(room, nextRoom) >= largestStray(size)) {
      here = next;
      room = nextRoom;
      step = Math.min(size * 2, LONGEST_STEP_MS);
    } else if (size > 1) {
      step = Math.floor(size / 2);
    } else {
      return { kind: "changes", at: direction === 1 ? next : here };
    }
  }
  return { kind: "rangeEnds", at: direction === 1 ? sky.range.end : sky.range.start };
}

/** Distance to the nearer border in mas, or a negative number outside the arc. */
function roomInside(sky: Sky, body: Body, arc: Arc, at: UtcMs): number {
  const exact = sky.exactSiderealLongitude(body, at);
  const passed = wrapMas(Math.floor(exact) - arc.start) + (exact % 1);
  const left = arc.end - arc.start - passed;
  return left > 0 ? Math.min(passed, left) : -1;
}

/** The most a body can stray outside the longitudes at the two ends of a step, in mas. */
export function largestStray(stepMs: number): number {
  if (stepMs <= 1) return 0; // There is no instant in between.
  const curve = (MAX_ACCELERATION * (stepMs / DAY_MS) ** 2) / 8;
  return stepMs <= FINE_STEP_MS ? curve : curve + ROUGHNESS_MAS;
}
