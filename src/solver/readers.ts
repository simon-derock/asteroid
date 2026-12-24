import { type Chart, type Fact, type Limb, type Owner, starsFrom } from "../rules/index.ts";
import type { Mas } from "../units/angle.ts";
import type { Interval, UtcMs } from "../units/instant.ts";
import { LAGNAM_STEP } from "./lagnam-index.ts";
import type { SkyIndex } from "./sky-index.ts";
import { type Stays, staysBetween } from "./stays.ts";
import { NO_WINDOWS, type Windows } from "./windows.ts";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/**
 * Where the windows fill a quarter of a block or more, the whole block is worked out and kept for
 * the next question. Where less remains, only what is inside the windows is (SOLVE-005).
 */
const WORTH_KEEPING = 0.25;
/** How much of a window is worked out at once, so that a long one is not done in vain. */
const LAGNAM_CHUNK = DAY;
const LIMB_CHUNK = 30 * DAY;

export interface LimbStay extends Interval {
  readonly value: number;
}

/** Everything a search looks at. Only the last two know the place. */
export interface SearchSources {
  readonly index: SkyIndex;
  /**
   * The stays that touch `within`, in order. The first and the last may reach outside it. A gap
   * means that the limb has no value there, such as a weekday where the Sun does not rise.
   */
  readonly limbStays: (limb: Limb, within: Interval) => readonly LimbStay[];
  /** Left out while no place is chosen. */
  readonly lagnamAt?: (at: UtcMs) => Mas;
  /** The eighths of each day, with a gap for each night. Needs a place, as the next one does. */
  readonly dayPartStays?: (within: Interval) => readonly LimbStay[];
  /** The days of one Tamil month, with the day as value. */
  readonly tamilDayStays?: (month: number, within: Interval) => readonly LimbStay[];
  readonly owner?: Owner;
}

/**
 * Reads one fact forward through time: `value` holds until `until`.
 * Hot path: a search moves through millions of stays, so nothing is created on the way.
 */
export class FactReader {
  value = 0;
  until = Number.NEGATIVE_INFINITY;
  private stays: Stays = NOTHING_YET;
  private at = 0;
  private readonly load: (at: number, limit: number) => Stays;

  /** `load` returns stays that start at or before `at`. It may stop before `limit`. */
  constructor(load: (at: number, limit: number) => Stays) {
    this.load = load;
  }

  /** Moves to `at`, never back. Nothing at or after `limit` is looked at. */
  seek(at: number, limit: number): void {
    if (at < this.until) return;
    if (at >= this.stays.end) {
      this.stays = this.load(at, limit);
      this.at = 0;
    }
    const { times, values, end } = this.stays;
    let i = this.at;
    // Usually the next stay is wanted, so look nearby first, then halve the distance.
    for (let near = 0; near < 4 && i + 1 < times.length; near++) {
      if ((times[i + 1] as number) > at) break;
      i++;
    }
    let low = i;
    let high = times.length;
    if (i + 1 < high && (times[i + 1] as number) <= at) {
      while (high - low > 1) {
        const middle = (low + high) >> 1;
        if ((times[middle] as number) <= at) low = middle;
        else high = middle;
      }
    }
    this.at = low;
    this.value = values[low] as number;
    this.until = low + 1 < times.length ? (times[low + 1] as number) : end;
  }
}

/** Fills `values` for `at` and returns how long all of them hold, up to `limit`. */
export function readAll(
  readers: readonly FactReader[],
  values: number[],
  at: number,
  limit: number,
): number {
  let until = limit;
  for (let i = 0; i < readers.length; i++) {
    const reader = readers[i] as FactReader;
    reader.seek(at, limit);
    values[i] = reader.value;
    if (reader.until < until) until = reader.until;
  }
  return until;
}

const NOTHING_YET: Stays = {
  times: new Float64Array(0),
  values: new Uint8Array(0),
  end: Number.NEGATIVE_INFINITY,
};

/** `within` is the time that will be read. It decides whether the Lagnam is worth keeping. */
export function readerOf(
  fact: Fact,
  sources: SearchSources,
  within: Windows = NO_WINDOWS,
): FactReader {
  const { index, limbStays, owner } = sources;
  switch (fact.kind) {
    case "sign": {
      if (fact.body === "lagnam") return lagnamReader(fact.chart, sources, within);
      const { kind, body, chart } = fact;
      return new FactReader((at) => index.staysAt({ kind, body, chart }, at));
    }
    case "sunBand":
    case "backward":
      return new FactReader((at) => index.staysAt(fact, at));
    case "limb":
      return new FactReader(stayLoader((within) => limbStays(fact.limb, within), index));
    case "birthMoon": {
      const sign = known(owner?.moonSign, "the owner's moonSign");
      return new FactReader((at, limit) => ({
        times: Float64Array.of(at),
        values: Uint8Array.of(sign),
        end: limit,
      }));
    }
    case "starCount": {
      const from = known(owner?.nakshatra, "the owner's nakshatra");
      const counted = (within: Interval): readonly LimbStay[] =>
        limbStays("nakshatra", within).map((stay) => ({
          ...stay,
          value: starsFrom(from, stay.value),
        }));
      return new FactReader(stayLoader(counted, index));
    }
    case "dayPart":
      return new FactReader(stayLoader(known(sources.dayPartStays, "a place"), index));
    case "tamilDay": {
      const stays = known(sources.tamilDayStays, "a place");
      return new FactReader(stayLoader((within) => stays(fact.month, within), index));
    }
  }
}

function known<T>(value: T | undefined, what: string): T {
  if (value === undefined) throw new Error(`this search needs ${what}`);
  return value;
}

/** The Lagnam in one chart, or only whether its sign is an accepted one. */
export function lagnamReader(
  chart: Chart,
  sources: SearchSources,
  within: Windows,
  accepts?: readonly boolean[],
): FactReader {
  const { index } = sources;
  const lagnamAt = known(sources.lagnamAt, "a place");
  const signs = index.division(chart);
  const division =
    accepts === undefined
      ? signs
      : { ...signs, values: signs.values.map((sign) => (accepts[sign] === true ? 1 : 0)) };
  const key = accepts === undefined ? chart : `${chart} ${accepts.map(Number).join("")}`;
  const kept = index.lagnam(lagnamAt);
  const coverage = kept.coverage(within);
  const step = Math.max(1, Math.round(LAGNAM_STEP / index.pace));
  const chunk = Math.max(1, Math.round(LAGNAM_CHUNK / index.pace));
  const longitudeAt = (at: number): number => lagnamAt(at as UtcMs);
  return new FactReader((at, limit) =>
    (coverage.get(kept.blockOf(at)) ?? 0) >= WORTH_KEEPING
      ? kept.staysAt(key, division, at)
      : staysBetween({ longitudeAt, step }, division, at, Math.min(limit, at + chunk)),
  );
}

/** Fills the gaps between stays with 0, which no condition accepts. */
function stayLoader(
  staysIn: (within: Interval) => readonly LimbStay[],
  { pace }: SkyIndex,
): (at: number, limit: number) => Stays {
  const chunk = Math.max(1, Math.round(LIMB_CHUNK / pace));
  return (at, limit) => {
    const end = Math.min(limit, at + chunk);
    const times: number[] = [];
    const values: number[] = [];
    let covered = at;
    for (const stay of staysIn({ start: at as UtcMs, end: end as UtcMs })) {
      if (stay.end <= covered) continue;
      if (stay.start >= end) break;
      if (stay.start > covered) {
        times.push(covered);
        values.push(0);
      }
      times.push(Math.max(stay.start, covered));
      values.push(stay.value);
      covered = stay.end;
    }
    if (covered < end) {
      times.push(covered);
      values.push(0);
    }
    return { times: Float64Array.from(times), values: Uint8Array.from(values), end };
  };
}
