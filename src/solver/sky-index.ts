import type { Body, Sky } from "../ephemeris/sky.ts";
import { type Chart, driftAt, PROBE, type SignIn, sunBandOf, sunLimitOf } from "../rules/index.ts";
import { FULL_CIRCLE_MAS, type Mas, SIGN_MAS, wrapMas } from "../units/angle.ts";
import type { Interval, UtcMs } from "../units/instant.ts";
import { LagnamIndex } from "./lagnam-index.ts";
import { type Division, divisionOf, flipsBetween, type Stays, staysBetween } from "./stays.ts";

/** A fact that is the same everywhere on Earth and depends on positions alone. */
export type SkyFact =
  | { readonly kind: "sign"; readonly body: Body; readonly chart: Chart }
  | { readonly kind: "sunBand" | "backward"; readonly body: Body };

const DAY = 86_400_000;
/** Steps in one block. Filling a block takes a millisecond or two for any body and chart. */
const BLOCK_STEPS = 32;

/**
 * Days in which a body turns at most once and moves less than half a circle.
 * The closest turns are Mercury's: it goes backward for about three weeks at a time.
 */
const STEP_DAYS: Readonly<Record<Body, number>> = {
  sun: 8,
  moon: 1,
  mercury: 4,
  venus: 8,
  mars: 8,
  jupiter: 16,
  saturn: 16,
  rahu: 16,
  ketu: 16,
};
const NEVER_TURNS: ReadonlySet<Body> = new Set(["sun", "moon", "rahu", "ketu"]);
/** Milliarcseconds in one part of each chart. Source: SPEC.md section 3. */
const PART_MAS: Readonly<Record<Chart, number>> = {
  D1: SIGN_MAS,
  D9: 12_000_000,
  D10: 10_800_000,
};

/**
 * Remembers when each body changes sign. Each stretch of time is worked out when first asked for,
 * so a search pays only for what it looks at, and `prepare` can do it ahead of time.
 */
export class SkyIndex {
  readonly sky: Sky;
  readonly signIn: SignIn;
  /** How many times faster than the real sky this one moves. Always 1 outside tests. */
  readonly pace: number;
  /** See `driftAt`. */
  readonly probe: number;
  private readonly charts = new Map<Chart, Division>();
  private readonly places = new WeakMap<(at: UtcMs) => Mas, LagnamIndex>();
  private readonly tracks = new Map<string, Track>();

  /** Tests speed the sky up, so that they can check every single instant. */
  constructor(sky: Sky, signIn: SignIn, pace = 1, probe = Math.max(1, Math.round(PROBE / pace))) {
    this.probe = probe;
    this.sky = sky;
    this.signIn = signIn;
    this.pace = pace;
  }

  /** The stays of the block that holds `at`. */
  staysAt(fact: SkyFact, at: number): Stays {
    const { range } = this.sky;
    if (at < range.start || at >= range.end) throw new RangeError(`outside the sky: ${at}`);
    const track = this.trackOf(fact);
    const length = track.step * BLOCK_STEPS;
    const number = Math.floor((at - range.start) / length);
    const known = track.blocks[number];
    if (known !== undefined) return known;
    const start = range.start + number * length;
    const end = Math.min(start + length, range.end);
    const stays = track.find(start, end);
    track.blocks[number] = stays;
    return stays;
  }

  /** Fills every block that touches `range`, one per step, so the caller can pause or stop. */
  *prepare(facts: readonly SkyFact[], range: Interval): Generator<void, void> {
    for (const fact of facts) {
      let at: number = range.start;
      while (at < range.end) {
        at = this.staysAt(fact, at).end;
        yield;
      }
    }
  }

  /** What is known about the Lagnam of one place. The same function always finds the same one. */
  lagnam(lagnamAt: (at: UtcMs) => Mas): LagnamIndex {
    let known = this.places.get(lagnamAt);
    if (known === undefined) {
      known = new LagnamIndex(lagnamAt, this.sky.range, this.pace);
      this.places.set(lagnamAt, known);
    }
    return known;
  }

  /** Whether every stay of a fact between two instants has been worked out already. */
  isFilled(fact: SkyFact, start: number, end: number): boolean {
    const { step, blocks } = this.trackOf(fact);
    const { range } = this.sky;
    const length = step * BLOCK_STEPS;
    for (let at = start; at < end; at += length) {
      if (blocks[Math.floor((at - range.start) / length)] === undefined) return false;
    }
    return blocks[Math.floor((end - 1 - range.start) / length)] !== undefined;
  }

  /** Where the signs of a chart begin and end. */
  division(chart: Chart): Division {
    let division = this.charts.get(chart);
    if (division === undefined) {
      division = chartDivision(this.signIn, chart);
      this.charts.set(chart, division);
    }
    return division;
  }

  /** The memory used by everything found so far, in bytes. */
  get bytes(): number {
    let total = 0;
    for (const { blocks } of this.tracks.values()) {
      for (const block of blocks) {
        if (block) total += block.times.byteLength + block.values.byteLength;
      }
    }
    return total;
  }

  private trackOf(fact: SkyFact): Track {
    const key = `${fact.kind} ${fact.body} ${fact.kind === "sign" ? fact.chart : ""}`;
    let track = this.tracks.get(key);
    if (track === undefined) {
      track = { ...this.pathOf(fact), blocks: [] };
      this.tracks.set(key, track);
    }
    return track;
  }

  private pathOf(fact: SkyFact): Omit<Track, "blocks"> {
    const { sky, probe } = this;
    const { kind, body } = fact;
    const step = this.stepOf(body);
    const turns = !NEVER_TURNS.has(body);
    const bodyDrift = (at: number): number => driftAt(sky, body, at, probe);
    if (kind === "backward") {
      const isBackward = (at: number): number => (bodyDrift(at) < 0 ? 1 : 0);
      return { step, find: (start, end) => flipsBetween(isBackward, step, start, end) };
    }
    if (kind === "sign") {
      const longitudeAt = (at: number) => sky.exactSiderealLongitude(body, at as UtcMs);
      const motion = { longitudeAt, step, ...(turns ? { driftAt: bodyDrift } : {}) };
      const division = this.division(fact.chart);
      return { step, find: (start, end) => staysBetween(motion, division, start, end) };
    }
    const near = Math.min(step, this.stepOf("sun"));
    const longitudeAt = (at: number) =>
      sky.exactSiderealLongitude(body, at as UtcMs) -
      sky.exactSiderealLongitude("sun", at as UtcMs);
    const gapDrift = (at: number) => bodyDrift(at) - driftAt(sky, "sun", at, probe);
    const motion = { longitudeAt, step: near, ...(turns ? { driftAt: gapDrift } : {}) };
    const division = sunDivision(body);
    return { step: near, find: (start, end) => staysBetween(motion, division, start, end) };
  }

  private stepOf(body: Body): number {
    return Math.max(1, Math.round((STEP_DAYS[body] * DAY) / this.pace));
  }
}

interface Track {
  readonly step: number;
  readonly find: (start: number, end: number) => Stays;
  readonly blocks: (Stays | undefined)[];
}

/** The parts of the circle, counted from the Sun, that `sunBandOf` tells apart. */
function sunDivision(body: Body): Division {
  const { forward, backward } = sunLimitOf(body) ?? { forward: 0, backward: 0 };
  // A far border is one past the last clear milliarcsecond, since the limit itself is clear.
  const farForward = FULL_CIRCLE_MAS - forward + 1;
  const farBackward = FULL_CIRCLE_MAS - backward + 1;
  const borders = [...new Set([backward, forward, farForward, farBackward])].map(wrapMas);
  return divisionOf(borders, (start) => sunBandOf(body, start));
}

export function chartDivision(signIn: SignIn, chart: Chart): Division {
  const part = PART_MAS[chart];
  const borders = Array.from({ length: FULL_CIRCLE_MAS / part }, (_, i) => (i * part) as Mas);
  return divisionOf(borders, (start) => signIn(chart, start));
}
