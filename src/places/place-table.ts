import { place as pointOf } from "../units/place.ts";

// Reads data/places/places.json. tools/places/build_places.py writes it and explains the format.

const BASE = 90;
const BACKSLASH = 92;
const FIRST_DIGIT = 35;

/** A country, state, district or taluk. */
export interface Area {
  /** The larger area around it. Countries have none. */
  readonly parent: Area | undefined;
  readonly english: string;
  /** Empty when no Tamil name is recorded. */
  readonly tamil: string;
}

/** Places that share an area and a time zone. */
export interface Group {
  readonly area: Area;
  readonly zone: string;
}

/** Everything known about the places. A place is a position in these lists. */
export interface PlaceTable {
  /** The day GeoNames made the data, such as "2026-12-23". */
  readonly version: string;
  readonly areas: readonly Area[];
  readonly groups: readonly Group[];
  readonly english: readonly string[];
  /** Empty when no Tamil name is recorded. */
  readonly tamil: readonly string[];
  /** Older and other spellings, in both scripts. */
  readonly others: ReadonlyMap<number, readonly string[]>;
  readonly latitude: Float64Array;
  readonly longitude: Float64Array;
  /** Ten times the logarithm of the population, or 0 when it is not known. */
  readonly size: Uint8Array;
  readonly groupOf: Uint16Array;
}

/** Takes the parsed file. Throws a RangeError when it does not have the expected form. */
export function readPlaceTable(json: unknown): PlaceTable {
  if (typeof json !== "object" || json === null) throw new RangeError("not place data");
  const file = json as Readonly<Record<string, unknown>>;
  const names = texts(file, "names");
  const count = names.length;
  const north = steps(text(file, "latitude"), count);
  const east = steps(text(file, "longitude"), count);
  const sizes = text(file, "size");
  if (sizes.length !== count) throw new RangeError("not one size for each place");

  const areas = readAreas(texts(file, "areas"));
  const groups: Group[] = [];
  const groupOf = new Uint16Array(count);
  const latitude = new Float64Array(count);
  const longitude = new Float64Array(count);
  let next = 0;
  for (const line of texts(file, "groups")) {
    const [area = "", zone = "", ...rest] = line.split("|");
    const [members = Number.NaN, south = Number.NaN, west = Number.NaN] = rest.map(Number);
    const around = areas[Number(area)];
    if (!around || !zone || !(members > 0) || next + members > count) throw broken(line);
    for (const end = next + members; next < end; next++) {
      const at = pointOf((south + (north[next] ?? 0)) / 1000, (west + (east[next] ?? 0)) / 1000);
      latitude[next] = at.latitude;
      longitude[next] = at.longitude;
      groupOf[next] = groups.length;
    }
    groups.push({ area: around, zone });
  }
  if (next !== count) throw new RangeError("some places belong to no group");

  const english: string[] = [];
  const tamil: string[] = [];
  const others = new Map<number, readonly string[]>();
  for (const line of names) {
    const [first = "", second = "", ...rest] = line.split("|");
    if (first === "") throw broken(line);
    if (rest.length > 0) others.set(english.length, rest);
    english.push(first);
    tamil.push(second);
  }
  const size = Uint8Array.from(sizes, digit);
  const version = text(file, "version");
  return {
    version,
    areas,
    groups,
    english,
    tamil,
    others,
    latitude,
    longitude,
    size,
    groupOf,
  };
}

function readAreas(lines: readonly string[]): Area[] {
  const areas: Area[] = [];
  for (const line of lines) {
    const [parent = "", english = "", tamil = ""] = line.split("|");
    const around = parent === "" ? undefined : areas[Number(parent)];
    if (english === "" || (parent !== "" && !around)) throw broken(line);
    areas.push({ parent: around, english, tamil });
  }
  return areas;
}

/** Numbers of three digits. All first digits come first, then all second, then all third. */
function steps(digits: string, count: number): Float64Array {
  if (digits.length !== 3 * count) throw new RangeError("not three digits for each place");
  const values = new Float64Array(count);
  for (let i = 0; i < digits.length; i++) {
    const at = i % count;
    values[at] = (values[at] ?? 0) * BASE + digit(digits.charAt(i));
  }
  return values;
}

function digit(character: string): number {
  const code = character.charCodeAt(0);
  const value = code - FIRST_DIGIT - (code > BACKSLASH ? 1 : 0);
  if (!(value >= 0 && value < BASE) || code === BACKSLASH) throw broken(character);
  return value;
}

function text(file: Readonly<Record<string, unknown>>, name: string): string {
  const value = file[name];
  if (typeof value !== "string") throw new RangeError(`place data without ${name}`);
  return value;
}

function texts(file: Readonly<Record<string, unknown>>, name: string): readonly string[] {
  const value = file[name];
  if (!Array.isArray(value) || !value.every((line) => typeof line === "string")) {
    throw new RangeError(`place data without ${name}`);
  }
  return value;
}

function broken(line: string): RangeError {
  return new RangeError(`not a line of place data: ${line.slice(0, 80)}`);
}

/** The area itself, then every larger one around it, up to the country. */
export function areasFrom(area: Area): readonly Area[] {
  return area.parent ? [area, ...areasFrom(area.parent)] : [area];
}
