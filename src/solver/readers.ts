import type { Chart, Fact, Limb } from "../rules/index.ts";
import type { Mas } from "../units/angle.ts";
import type { Interval, UtcMs } from "../units/instant.ts";
import type { SkyFact, SkyIndex } from "./sky-index.ts";
import { type Stays, staysBetween } from "./stays.ts";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** In an hour the Lagnam moves less than half a circle anywhere between 60°S and 60°N. */
const LAGNAM_STEP = HOUR;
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

export function readerOf(fact: Fact, sources: SearchSources): FactReader {
  if (fact.kind === "limb") return new FactReader(limbLoader(fact.limb, sources));
  if (isSkyFact(fact)) return new FactReader((at) => sources.index.staysAt(fact, at));
  return new FactReader(lagnamLoader(fact.kind === "sign" ? fact.chart : "D1", sources));
}

function isSkyFact(fact: Fact): fact is SkyFact {
  return fact.kind !== "limb" && fact.body !== "lagnam";
}

function lagnamLoader(
  chart: Chart,
  { index, lagnamAt }: SearchSources,
): (at: number, limit: number) => Stays {
  if (lagnamAt === undefined) throw new Error("the Lagnam needs a place");
  const longitudeAt = (at: number): number => lagnamAt(at as UtcMs);
  const step = Math.max(1, Math.round(LAGNAM_STEP / index.pace));
  const chunk = Math.max(1, Math.round(LAGNAM_CHUNK / index.pace));
  return (at, limit) =>
    staysBetween({ longitudeAt, step }, index.division(chart), at, Math.min(limit, at + chunk));
}

function limbLoader(
  limb: Limb,
  { index, limbStays }: SearchSources,
): (at: number, limit: number) => Stays {
  const chunk = Math.max(1, Math.round(LIMB_CHUNK / index.pace));
  return (at, limit) => {
    const end = Math.min(limit, at + chunk);
    const times: number[] = [];
    const values: number[] = [];
    let covered = at;
    for (const stay of limbStays(limb, { start: at as UtcMs, end: end as UtcMs })) {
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
