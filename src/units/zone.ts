import { type LocalTime, localAt, wallMs } from "./civil.ts";
import { type Interval, type UtcMs, utcMs } from "./instant.ts";

/** A time during which a zone's clocks did not change. */
export interface Period extends Interval {
  /** Milliseconds to add to UTC to get local time. Positive to the east. */
  readonly offsetMs: number;
}

/** Plain data, so it can be sent to a worker. */
export interface Zone {
  /** The current IANA name, even when the zone was found by an old one. */
  readonly name: string;
  /** In order, each starting where the one before it ends. */
  readonly periods: readonly Period[];
}

/** Every instant that a local time can mean (TIME-002). The caller has to handle all three. */
export type InstantMatch =
  | { readonly kind: "one"; readonly instant: UtcMs }
  /** Clocks were moved back, so they showed this time twice. */
  | { readonly kind: "repeated"; readonly first: UtcMs; readonly second: UtcMs }
  /**
   * Clocks were moved forward, so they never showed this time. For a clock that was not moved in
   * time, `withOldOffset` is right. For one that was moved too early, `withNewOffset` is right.
   */
  | {
      readonly kind: "skipped";
      readonly withOldOffset: UtcMs;
      readonly withNewOffset: UtcMs;
    };

/** What a calendar and a clock show at an instant. */
export interface ZonedTime extends LocalTime {
  readonly offsetMs: number;
}

export function instantOf(local: LocalTime, zone: Zone): InstantMatch {
  const wall = wallMs(local);
  const [first, second] = zone.periods
    .map(({ start, end, offsetMs }) => ({ at: utcMs(wall - offsetMs), start, end }))
    .filter(({ at, start, end }) => at >= start && at < end);
  if (first && second) return { kind: "repeated", first: first.at, second: second.at };
  if (first) return { kind: "one", instant: first.at };
  // Nothing showed this time, so the first period that starts later on the clock follows the gap.
  const next = zone.periods.findIndex(({ start, offsetMs }) => start + offsetMs > wall);
  const [before, after] = [zone.periods[next - 1], zone.periods[next]];
  if (!before || !after) throw new RangeError(`outside the data for ${zone.name}`);
  return {
    kind: "skipped",
    withOldOffset: utcMs(wall - before.offsetMs),
    withNewOffset: utcMs(wall - after.offsetMs),
  };
}

/** Throws a RangeError when the local date is outside 1900-01-01 to 2099-12-31 (TIME-003). */
export function localTimeAt(at: UtcMs, zone: Zone): ZonedTime {
  const offsetMs = offsetAt(at, zone);
  return { ...localAt(at + offsetMs), offsetMs };
}

/**
 * Milliseconds to add to UTC to get local time. It also answers for the weeks just outside the
 * range, which the panchangam needs, and throws a RangeError beyond the data.
 */
export function offsetAt(at: UtcMs, zone: Zone): number {
  const period = zone.periods.find(({ start, end }) => at >= start && at < end);
  if (!period) throw new RangeError(`outside the data for ${zone.name}: ${at}`);
  return period.offsetMs;
}
