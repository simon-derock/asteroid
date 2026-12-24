import * as fc from "fast-check";
import { CHARTS, type Condition, type Moment, POINTS } from "../../rules/index.ts";
import { type Interval, interval, utcMs } from "../../units/instant.ts";
import type { SearchSources } from "../readers.ts";
import { SkyIndex } from "../sky-index.ts";
import { everyMoment, type Sources } from "./fast-sky.ts";

// Tests only. Random boards over short stretches in which every millisecond has been looked up.

/** 100,000 times faster: a day takes 864 ms, the Lagnam's D9 sign about 8 ms. */
export const PACE = 100_000;
/** About 2 days each, spread over the 200 years. */
export const STRETCH = 2000;

/**
 * The same sources with search steps 16 times shorter, so that steps cut through most windows.
 * Only for searches: squares count rounds by the true pace.
 */
export function inShortSteps({ search }: Sources): SearchSources {
  const { sky, signIn, probe } = search.index;
  return { ...search, index: new SkyIndex(sky, signIn, PACE * 16, probe) };
}

export interface Stretch {
  readonly range: Interval;
  readonly moments: readonly Moment[];
}

export function stretchesOf(quick: Sources, count: number): readonly Stretch[] {
  return Array.from({ length: count }, (_, i) => {
    const start = utcMs(i * Math.floor(63_000_000 / count) + 12_345);
    const range = interval(start, utcMs(start + STRETCH));
    return { range, moments: everyMoment(quick.moment, range) };
  });
}

/** Pieces in the squares they really have at one instant, so that the board has a match there. */
export function piecesAt(
  moment: Moment,
  picks: readonly (readonly [point: number, chart: number])[],
): readonly Condition[] {
  const pieces = new Map<string, Condition>();
  for (const [p, c] of picks) {
    const body = POINTS[p] as (typeof POINTS)[number];
    const chart = CHARTS[c] as (typeof CHARTS)[number];
    const signs = [moment.signIn(chart, moment.longitude(body))];
    pieces.set(`${body} ${chart}`, { kind: "inSign", body, chart, signs });
  }
  return [...pieces.values()];
}

export const anyPicks = (most: number, least = 1) =>
  fc.array(fc.tuple(fc.nat({ max: POINTS.length - 1 }), fc.nat({ max: CHARTS.length - 1 })), {
    minLength: least,
    maxLength: most,
  });
export const anyInstant = fc.nat({ max: STRETCH - 1 });

/** Set BOARDS and SEED to look further than the everyday run does. */
export const BOARDS = Number(process.env.BOARDS ?? 1000);
export const SEED = Number(process.env.SEED ?? 20261224);
export const LONG = { timeout: 60_000 };
