import { type NameIndex, nameIndex } from "./name-index.ts";
import { type Area, areasFrom, type PlaceTable, readPlaceTable } from "./place-table.ts";
import { worthOfPlaces } from "./ranking.ts";
import { lettersOf, soundOf } from "./sound.ts";

/** Ten times the logarithm of 10,000 people. */
const TOWN_SIZE = 40;

export interface AreaName {
  readonly area: Area;
  readonly sound: string;
}

/** The places and what is worked out once, so that each search is quick. */
export interface PlaceData extends PlaceTable {
  readonly index: NameIndex;
  readonly areaNames: readonly AreaName[];
  readonly worth: Float64Array;
  /** The towns of each state, to say where a village lies. */
  readonly towns: ReadonlyMap<Area, readonly number[]>;
}

/** Takes the parsed file. Throws a RangeError when it does not have the expected form. */
export function readPlaceData(json: unknown): PlaceData {
  const table = readPlaceTable(json);
  const areaNames = table.areas.flatMap((area) =>
    [area.english, area.tamil]
      .filter((name) => name !== "")
      .map((name) => ({ area, sound: soundOf(lettersOf(name)) })),
  );
  return {
    ...table,
    index: nameIndex(table),
    areaNames,
    worth: worthOfPlaces(table),
    towns: townsByState(table),
  };
}

/** The state of an area, or the country where no state is known. */
export function stateOf(area: Area): Area {
  return areasFrom(area).at(-2) ?? area;
}

function townsByState(table: PlaceTable): ReadonlyMap<Area, readonly number[]> {
  const states = table.groups.map((group) => stateOf(group.area));
  const towns = new Map<Area, number[]>(states.map((state) => [state, []]));
  for (const [place, group] of table.groupOf.entries()) {
    const state = states[group];
    if (state && (table.size[place] ?? 0) >= TOWN_SIZE) towns.get(state)?.push(place);
  }
  return towns;
}
