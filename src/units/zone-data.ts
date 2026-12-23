import { type Interval, interval, utcMs } from "./instant.ts";
import type { Period, Zone } from "./zone.ts";

// Reads data/zones/zones.json. tools/zones/build_zones.py writes it and explains the format.

const SECOND = 1000;
const DAY_SECONDS = 86_400;

/** Every zone and old name of one IANA release. A zone is decoded when it is asked for. */
export interface ZoneData {
  /** The IANA release, such as "2026f". */
  readonly version: string;
  readonly range: Interval;
  readonly zones: ReadonlyMap<string, string>;
  /** From an old name to the current one. */
  readonly links: ReadonlyMap<string, string>;
}

/** Takes the parsed file. Throws a RangeError when it does not have the expected form. */
export function readZoneData(json: unknown): ZoneData {
  if (!isRecord(json)) throw new RangeError("not zone data");
  const { version, start, end } = json;
  if (typeof version !== "string" || typeof start !== "number" || typeof end !== "number") {
    throw new RangeError("zone data without a version or a range");
  }
  const zones = textMap(json.zones);
  const links = textMap(json.links);
  for (const [name, target] of links) {
    if (!zones.has(target)) throw new RangeError(`${name} leads to ${target}, which is no zone`);
  }
  return { version, range: interval(utcMs(start * SECOND), utcMs(end * SECOND)), zones, links };
}

/** Finds a zone by its current or old IANA name. Names are case-sensitive. */
export function findZone(data: ZoneData, name: string): Zone | undefined {
  const current = data.links.get(name) ?? name;
  const line = data.zones.get(current);
  return line === undefined ? undefined : { name: current, periods: decode(line, data.range) };
}

function decode(line: string, range: Interval): Period[] {
  const parts = line.split("|");
  const [offsets = [], gaps = []] = [parts[0], parts[2]].map(numbers);
  const order = [...(parts[1] ?? "")];
  if (parts.length !== 3 || order.length !== gaps.length) throw broken(line);

  const offsetNamed = (digit: string): number => {
    const seconds = offsets[Number.parseInt(digit, 36)];
    if (seconds === undefined || Math.abs(seconds) >= DAY_SECONDS) throw broken(line);
    return seconds * SECOND;
  };
  const periods: Period[] = [];
  let start = range.start;
  let offsetMs = offsetNamed("0");
  // Gaps are counted on the wall clock, always with the offset from before the change.
  let wall: number = range.start;
  for (const [i, gap] of gaps.entries()) {
    wall += gap * SECOND;
    const end = utcMs(wall - offsetMs);
    periods.push({ ...interval(start, end), offsetMs });
    start = end;
    offsetMs = offsetNamed(order[i] ?? "");
  }
  periods.push({ ...interval(start, range.end), offsetMs });
  return periods;
}

/** Whole numbers in base 36, separated by single spaces. */
function numbers(text = ""): number[] {
  if (text === "") return [];
  return text.split(" ").map((word) => {
    if (!/^-?[0-9a-z]+$/.test(word)) throw broken(text);
    return Number.parseInt(word, 36);
  });
}

function textMap(value: unknown): Map<string, string> {
  if (!isRecord(value)) throw new RangeError("zone data without zones or links");
  return new Map(
    Object.entries(value).map(([name, text]) => {
      if (typeof text !== "string") throw new RangeError(`${name} is not text`);
      return [name, text];
    }),
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function broken(line: string): RangeError {
  return new RangeError(`not a zone line: ${line.slice(0, 80)}`);
}
