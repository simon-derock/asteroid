import type { Body, Sky } from "../ephemeris/sky.ts";
import { type Chart, isClearOfSun, type SignIn, sunLimitOf } from "../rules/index.ts";
import { FULL_CIRCLE_MAS, type Mas, SIGN_MAS, wrapMas } from "../units/angle.ts";
import type { Interval, UtcMs } from "../units/instant.ts";
import {
  type Division,
  divisionOf,
  type Motion,
  type Stays,
  shortestArc,
  staysBetween,
} from "./stays.ts";

/** A fact that is the same everywhere on Earth and depends on positions alone. */
export type SkyFact =
  | { readonly kind: "sign"; readonly body: Body; readonly chart: Chart }
  | { readonly kind: "clearOfSun"; readonly body: Body };

const MINUTE = 60_000;
const DAY = 86_400_000;
/** 365.25 days. Small enough to fill between two frames of the interface. */
const BLOCK = 365.25 * DAY;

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
/** Long enough to see the drift above rounding, short enough to place a turn within 0.1 s. */
const PROBE = 10 * MINUTE;

/** Milliarcseconds in one part of each chart. Source: SPEC.md section 3. */
const PART_MAS: Readonly<Record<Chart, number>> = {
  D1: SIGN_MAS,
  D9: 12_000_000,
  D10: 10_800_000,
};

/**
 * Remembers when each body changes sign. Blocks of a year are filled when first asked for, so a
 * search pays only for what it looks at, and `prepare` can fill them ahead of time.
 */
export class SkyIndex {
  readonly sky: Sky;
  readonly signIn: SignIn;
  /** How many times faster than the real sky this one moves. Always 1 outside tests. */
  readonly pace: number;
  private readonly block: number;
  private readonly charts = new Map<Chart, Division>();
  private readonly tracks = new Map<string, Track>();

  /** Tests speed the sky up, so that they can check every single instant. */
  constructor(sky: Sky, signIn: SignIn, pace = 1) {
    this.sky = sky;
    this.signIn = signIn;
    this.pace = pace;
    this.block = Math.round(BLOCK / pace);
  }

  /** The stays of the block that holds `at`. */
  staysAt(fact: SkyFact, at: number): Stays {
    const { range } = this.sky;
    if (at < range.start || at >= range.end) throw new RangeError(`outside the sky: ${at}`);
    const track = this.trackOf(fact);
    const number = Math.floor((at - range.start) / this.block);
    const known = track.blocks[number];
    if (known !== undefined) return known;
    const start = range.start + number * this.block;
    const end = Math.min(start + this.block, range.end);
    const stays = staysBetween(track.motion, track.division, start, end);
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
    const key = fact.kind === "sign" ? `${fact.body} ${fact.chart}` : `${fact.body} clear`;
    let track = this.tracks.get(key);
    if (track === undefined) {
      track = { motion: this.motionOf(fact), division: this.divisionOf(fact), blocks: [] };
      this.tracks.set(key, track);
    }
    return track;
  }

  private motionOf({ kind, body }: SkyFact): Motion {
    const { sky, pace } = this;
    const alone = kind === "sign";
    const longitudeAt = alone
      ? (at: number) => sky.exactSiderealLongitude(body, at as UtcMs)
      : (at: number) =>
          sky.exactSiderealLongitude(body, at as UtcMs) -
          sky.exactSiderealLongitude("sun", at as UtcMs);
    const days = alone ? STEP_DAYS[body] : Math.min(STEP_DAYS[body], STEP_DAYS.sun);
    const step = Math.max(1, Math.round((days * DAY) / pace));
    if (NEVER_TURNS.has(body)) return { longitudeAt, step };
    const probe = Math.max(1, Math.round(PROBE / pace));
    return { longitudeAt, step, driftAt: driftOf(longitudeAt, probe, sky.range) };
  }

  private divisionOf(fact: SkyFact): Division {
    if (fact.kind === "sign") return this.division(fact.chart);
    const limit = sunLimitOf(fact.body) ?? 0;
    // The far border is one past the last clear milliarcsecond, since the limit itself is clear.
    const borders = [wrapMas(limit), wrapMas(FULL_CIRCLE_MAS - limit + 1)];
    return divisionOf(borders, (start) => (isClearOfSun(fact.body, start) ? 1 : 0));
  }
}

interface Track {
  readonly motion: Motion;
  readonly division: Division;
  readonly blocks: (Stays | undefined)[];
}

export function chartDivision(signIn: SignIn, chart: Chart): Division {
  const part = PART_MAS[chart];
  const borders = Array.from({ length: FULL_CIRCLE_MAS / part }, (_, i) => (i * part) as Mas);
  return divisionOf(borders, (start) => signIn(chart, start));
}

/** Which way a longitude moves: only the sign of the result means anything. */
function driftOf(
  longitudeAt: (at: number) => number,
  probe: number,
  range: Interval,
): (at: number) => number {
  return (at) => {
    const before = Math.max(at - probe, range.start);
    const after = Math.min(at + probe, range.end - 1);
    return shortestArc(longitudeAt(before), longitudeAt(after));
  };
}
