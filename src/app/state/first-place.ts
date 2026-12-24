import type { Language, PlaceChoice } from "../../present/contract.ts";

const CHENNAI = {
  id: "13.088,80.278,Chennai",
  latitude: 13.088,
  longitude: 80.278,
  zone: "Asia/Kolkata",
};

/**
 * Where the app starts until the reader chooses a place. It is written here, as recorded in
 * data/places, so that the first screen does not wait for 87,000 places to load.
 */
export const FIRST_PLACE: Readonly<Record<Language, PlaceChoice>> = {
  ta: { ...CHENNAI, name: "சென்னை", detail: "சென்னை, தமிழ்நாடு, இந்தியா" },
  en: { ...CHENNAI, name: "Chennai", detail: "Chennai, Tamil Nadu, India" },
};
