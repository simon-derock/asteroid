import type { LocalClock } from "../panchangam/index.ts";
import type { PlaceChoice, LocalTime as TypedTime } from "../present/contract.ts";
import type { UtcMs } from "../units/instant.ts";
import { type Place, place } from "../units/place.ts";
import {
  type CivilDate,
  type ClockTime,
  civilDate,
  clockTime,
  findZone,
  type InstantMatch,
  instantOf,
  offsetAt,
  type Zone,
  type ZoneData,
} from "../units/zone-index.ts";

// From what a user chose and typed to places, clocks and instants.

/** A chosen place with its clocks. */
export interface Site {
  readonly place: Place;
  readonly zone: Zone;
  readonly clock: LocalClock;
  /** One zone covers all of India and nothing else, so its name answers this (PAN-011). */
  readonly inIndia: boolean;
}

/** Throws a RangeError for a zone or a position that does not exist. */
export function siteOf(zones: ZoneData, choice: PlaceChoice): Site {
  const zone = findZone(zones, choice.zone);
  if (zone === undefined) throw new RangeError(`not a time zone: ${choice.zone}`);
  return {
    place: place(choice.latitude, choice.longitude),
    zone,
    clock: clockOf(zone),
    inIndia: zone.name === "Asia/Kolkata",
  };
}

/**
 * Dasa periods begin before the zone data and end after it. Only their dates are shown, so the
 * nearest known offset is good enough there. Positions are never asked for outside the data.
 */
function clockOf(zone: Zone): LocalClock {
  const first = zone.periods[0];
  const last = zone.periods.at(-1);
  if (first === undefined || last === undefined) throw new RangeError(`no times: ${zone.name}`);
  return (at) => {
    if (at < first.end) return first.offsetMs;
    if (at >= last.start) return last.offsetMs;
    return offsetAt(at, zone);
  };
}

/** `YYYY-MM-DD`. Throws a RangeError for anything else, and outside 1900 to 2099 (TIME-003). */
export function dateFrom(text: string): CivilDate {
  const [, year, month, day] = /^(\d{4})-(\d\d)-(\d\d)$/.exec(text) ?? [];
  return civilDate(Number(year), Number(month), Number(day));
}

/** `HH:MM` or `HH:MM:SS`. Throws a RangeError for anything else. */
export function timeFrom(text: string): ClockTime {
  const [, hour, minute, second = "0"] = /^(\d\d):(\d\d)(?::(\d\d))?$/.exec(text) ?? [];
  return clockTime(Number(hour), Number(minute), Number(second));
}

/** Every instant that a typed time can mean (TIME-002). */
export function instantsOf({ date, time }: TypedTime, { zone }: Site): InstantMatch {
  return instantOf({ date: dateFrom(date), time: timeFrom(time) }, zone);
}

/**
 * The first instant at or after a clock time that is not a birth, such as the start of a day. If
 * clocks skipped it, that is the moment they were moved.
 */
export function firstInstantOf(date: CivilDate, time: ClockTime, { zone }: Site): UtcMs {
  const match = instantOf({ date, time }, zone);
  switch (match.kind) {
    case "one":
      return match.instant;
    case "repeated":
      return match.first;
    case "skipped": {
      // The skipped reading lies between the two answers, and the clocks were moved there too.
      const moved = zone.periods.find(
        ({ start }) => start > match.withNewOffset && start <= match.withOldOffset,
      );
      return moved?.start ?? match.withOldOffset;
    }
  }
}
