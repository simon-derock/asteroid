import type { Body } from "../ephemeris/sky.ts";
import type { Chart, Fact, Point } from "../rules/index.ts";
import { arcFrom, FULL_CIRCLE_MAS, type Mas, wrapMas } from "../units/angle.ts";
import type { UtcMs } from "../units/instant.ts";
import { readerOf, type SearchSources } from "./readers.ts";
import { type Division, partAt } from "./stays.ts";
import type { Windows } from "./windows.ts";

const DAY = 86_400_000;

/**
 * Days for one round of the sidereal zodiac, for the points that never turn. Negative means
 * backward. They only tell how many whole rounds fit between two positions, so four digits would
 * do. Moon and Sun: sidereal month and year. Lagnam: one turn of the Earth against the stars.
 * Rahu: from the speed in `node.mean.v1` and the precession in `ayanamsa.lahiri.v1`.
 */
const ROUND_DAYS: Readonly<Partial<Record<Point, number>>> = {
  lagnam: 0.99726966,
  moon: 27.321661,
  sun: 365.256363,
  rahu: -6793.5,
  ketu: -6793.5,
};

/**
 * How many separate stays in each sign the windows contain, indexed by sign. A stay that a window
 * cuts off still counts, and one that two windows share counts in both.
 */
export function countVisits(
  point: Point,
  chart: Chart,
  within: Windows,
  sources: SearchSources,
): number[] {
  const round = ROUND_DAYS[point];
  return round === undefined || isWorthReading(point, chart, round, within, sources)
    ? countByReading({ kind: "sign", body: point, chart }, within, sources)
    : countByRounds(point, round, sources.index.division(chart), within, sources);
}

/**
 * Two positions for each window cost little when the windows are few. When there are many, it is
 * better to have the stays in the index, where the next question finds them without a look.
 */
function isWorthReading(
  point: Point,
  chart: Chart,
  round: number,
  within: Windows,
  { index }: SearchSources,
): boolean {
  const [first] = within;
  const last = within[within.length - 1];
  if (point === "lagnam" || !first || !last || within.length < 8) return false;
  if (index.isFilled({ kind: "sign", body: point, chart }, first.start, last.end)) return true;
  // About eight looks find one of the 120 changes in a round. Four questions share the cost.
  const days = ((last.end - first.start) * index.pace) / DAY;
  return 2 * within.length * 4 >= (days / Math.abs(round)) * 120 * 8;
}

/** The slow twin of `countByRounds`, and the only way for planets that turn back. */
export function countByReading(fact: Fact, within: Windows, sources: SearchSources): number[] {
  const counts = new Array<number>(13).fill(0);
  const reader = readerOf(fact, sources);
  for (const { start, end } of within) {
    let last = 0;
    for (let at: number = start; at < end; at = reader.until) {
      reader.seek(at, end);
      if (reader.value !== last) counts[reader.value] = (counts[reader.value] as number) + 1;
      last = reader.value;
    }
  }
  return counts;
}

/** Two positions and simple counting, instead of finding when each border is crossed. */
function countByRounds(
  point: Point,
  roundDays: number,
  division: Division,
  within: Windows,
  { index, lagnamAt }: SearchSources,
): number[] {
  if (point === "lagnam" && lagnamAt === undefined) throw new Error("the Lagnam needs a place");
  const kept = point === "lagnam" && lagnamAt ? index.lagnam(lagnamAt) : undefined;
  const longitudeAt = (at: number): Mas =>
    kept !== undefined
      ? kept.longitudeAt(at)
      : wrapMas(index.sky.exactSiderealLongitude(point as Body, at as UtcMs));
  const { values } = division;
  const parts = values.length;
  const direction = Math.sign(roundDays);
  const round = (Math.abs(roundDays) * DAY) / index.pace;
  const counts = new Array<number>(13).fill(0);
  let wholeRounds = 0;
  for (const { start, end } of within) {
    const from = longitudeAt(start);
    const to = longitudeAt(end - 1);
    const arc = direction > 0 ? arcFrom(from, to) : arcFrom(to, from);
    const elapsed = (end - 1 - start) / round;
    const whole = Math.floor(elapsed);
    // The rest of the way in time and in angle agree, unless one is just past a full round.
    const off = elapsed - whole - arc / FULL_CIRCLE_MAS;
    wholeRounds += whole + (off > 0.75 ? 1 : off < -0.75 ? -1 : 0);
    let part = partAt(division, from);
    const last = partAt(division, to);
    let steps = ((((last - part) * direction) % parts) + parts) % parts;
    // Almost a full round can end in the part it started in.
    if (steps === 0 && arc > FULL_CIRCLE_MAS / 2) steps = parts;
    let value = values[part] as number;
    counts[value] = (counts[value] as number) + 1;
    for (; steps > 0; steps--) {
      part = (part + direction + parts) % parts;
      const next = values[part] as number;
      if (next !== value) counts[next] = (counts[next] as number) + 1;
      value = next;
    }
  }
  for (let part = 0; part < parts; part++) {
    const value = values[part] as number;
    if (value !== values[(part - 1 + parts) % parts]) {
      counts[value] = (counts[value] as number) + wholeRounds;
    }
  }
  return counts;
}
