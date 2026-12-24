import { type PlaceData, searchPlaces } from "../places/index.ts";
import type { Language, PlaceChoice } from "../present/contract.ts";

/** Places for a text that is still being typed, best first. */
export function placesFor(
  data: PlaceData,
  text: string,
  language: Language,
): readonly PlaceChoice[] {
  return searchPlaces(data, text, language).map(
    ({ id, name, nameLanguage, detail, latitude, longitude, zone }) => ({
      id,
      name,
      detail,
      latitude,
      longitude,
      zone,
      ...(nameLanguage === language ? {} : { nameLanguage }),
    }),
  );
}
