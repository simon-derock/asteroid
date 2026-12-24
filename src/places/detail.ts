import { type PlaceData, stateOf } from "./place-data.ts";
import { type Area, areasFrom } from "./place-table.ts";

// Writes a place for the reader. A Tamil text holds only recorded Tamil names (L10N-001): an area
// without one is left out, and the place itself then keeps its English name and says so.

export type Language = "ta" | "en";

/** Has every field of `PlaceChoice` in src/present/contract.ts. */
export interface FoundPlace {
  /** Stays the same as long as the place does: its coordinates and English name. */
  readonly id: string;
  readonly name: string;
  /** "en" in Tamil mode means that no Tamil name is recorded. */
  readonly nameLanguage: Language;
  /** An older or other name that was typed, such as Madras for Chennai. */
  readonly otherName?: string;
  /** Taluk, district, state and country. Says more when two places would look the same. */
  readonly detail: string;
  readonly latitude: number;
  readonly longitude: number;
  /** An IANA name, for `findZone`. */
  readonly zone: string;
}

const WORDS = {
  en: {
    taluk: (name: string) => `${name} taluk`,
    from: (km: number, side: string, town: string) => `${km} km ${side} of ${town}`,
    sides: [
      "north",
      "north-east",
      "east",
      "south-east",
      "south",
      "south-west",
      "west",
      "north-west",
    ],
  },
  ta: {
    taluk: (name: string) => `${name} வட்டம்`,
    from: (km: number, side: string, town: string) => `${town} – ${km} கி.மீ. ${side}`,
    sides: ["வடக்கு", "வடகிழக்கு", "கிழக்கு", "தென்கிழக்கு", "தெற்கு", "தென்மேற்கு", "மேற்கு", "வடமேற்கு"],
  },
} as const;

const KM_PER_DEGREE = 111.2;

/** `otherNames` holds the name each place was found by, where that is not its main name. */
export function describePlaces(
  data: PlaceData,
  places: readonly number[],
  language: Language,
  otherNames: ReadonlyMap<number, string> = new Map(),
): readonly FoundPlace[] {
  const texts = places.map((place) => ({
    place,
    ...nameIn(data, place, language),
    detail: areaText(data, place, language),
  }));
  const seen = new Map<string, number>();
  for (const { name, detail } of texts) {
    seen.set(`${name}|${detail}`, (seen.get(`${name}|${detail}`) ?? 0) + 1);
  }
  return texts.map(({ place, name, nameLanguage, detail }) => {
    const unclear = (seen.get(`${name}|${detail}`) ?? 0) > 1;
    const near = unclear ? nearText(data, place, language) : "";
    const otherName = otherNames.get(place);
    const latitude = data.latitude[place] ?? 0;
    const longitude = data.longitude[place] ?? 0;
    return {
      id: `${latitude},${longitude},${data.english[place]}`,
      name,
      nameLanguage,
      ...(otherName === undefined ? {} : { otherName }),
      detail: [near, detail].filter((part) => part !== "").join(", "),
      latitude,
      longitude,
      zone: groupOf(data, place).zone,
    };
  });
}

function nameIn(
  data: PlaceData,
  place: number,
  language: Language,
): { readonly name: string; readonly nameLanguage: Language } {
  const tamil = data.tamil[place] ?? "";
  if (language === "ta" && tamil !== "") return { name: tamil, nameLanguage: "ta" };
  return { name: data.english[place] ?? "", nameLanguage: "en" };
}

function areaText(data: PlaceData, place: number, language: Language): string {
  const areas = areasFrom(groupOf(data, place).area);
  const nameOf = (area: Area): string => (language === "ta" ? area.tamil : area.english);
  // Only villages at home have a taluk. A town is known without it.
  const [first] = areas;
  const taluk = areas.length === 4 && first ? nameOf(first) : "";
  const isVillage = data.size[place] === 0;
  const larger = areas.length === 4 ? areas.slice(1) : areas;
  return [taluk !== "" && isVillage ? WORDS[language].taluk(taluk) : "", ...larger.map(nameOf)]
    .filter((part) => part !== "")
    .join(", ");
}

/** Where a place lies, seen from the nearest town: "6 km north of Avinashi". */
function nearText(data: PlaceData, place: number, language: Language): string {
  const towns = data.towns.get(stateOf(groupOf(data, place).area)) ?? [];
  let nearest: { readonly km: number; readonly north: number; readonly east: number } | undefined;
  let name = "";
  for (const town of towns) {
    if (town === place || (language === "ta" && data.tamil[town] === "")) continue;
    const seen = distance(data, town, place);
    if (nearest && nearest.km <= seen.km) continue;
    nearest = seen;
    name = nameIn(data, town, language).name;
  }
  if (!nearest) return "";
  const { from, sides } = WORDS[language];
  const eighths = Math.round((Math.atan2(nearest.east, nearest.north) / Math.PI) * 4);
  return from(Math.max(1, Math.round(nearest.km)), sides[(eighths + 8) % 8] ?? "", name);
}

/** Flat-map distance, exact enough for whole kilometres inside a state. */
function distance(
  data: PlaceData,
  from: number,
  to: number,
): { readonly km: number; readonly north: number; readonly east: number } {
  const latitude = data.latitude[from] ?? 0;
  const north = (data.latitude[to] ?? 0) - latitude;
  const turn = (data.longitude[to] ?? 0) - (data.longitude[from] ?? 0);
  const east = (((turn + 540) % 360) - 180) * Math.cos((latitude * Math.PI) / 180);
  return { km: Math.hypot(north, east) * KM_PER_DEGREE, north, east };
}

function groupOf(data: PlaceData, place: number): PlaceData["groups"][number] {
  const group = data.groups[data.groupOf[place] ?? 0];
  if (!group) throw new RangeError(`no such place: ${place}`);
  return group;
}
