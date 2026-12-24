import { createHash } from "node:crypto";
import { globSync, readFileSync } from "node:fs";
import type { PlaceChoice } from "../../present/contract.ts";
import type { EngineData } from "../index.ts";

// Tests only. The files that the app ships, read from the disk.

const json = (file: string): unknown => JSON.parse(readFileSync(file, "utf8"));

/** Noon in Chennai on the day of SPEC.md section 20. */
export const NOW = Date.parse("2026-12-24T12:00:00+05:30");

const manifest = json("data/ephemeris/manifest.json") as { readonly file: string };

export const REAL_DATA: EngineData = {
  ephemeris: {
    manifest,
    bytes: new Uint8Array(readFileSync(`data/ephemeris/${manifest.file}`)),
  },
  sha256: async (bytes) => createHash("sha256").update(bytes).digest("hex"),
  zones: json("data/zones/zones.json"),
  rulebook: globSync("rulebook/{yogas,opening}/*.json").sort().map(json),
  places: async () => json("data/places/places.json"),
  people: async () => json("data/people/people.json"),
  now: () => NOW,
};

const choice = (name: string, latitude: number, longitude: number, zone: string): PlaceChoice => ({
  id: name,
  name,
  detail: "",
  latitude,
  longitude,
  zone,
});

export const CHENNAI = choice("Chennai", 13.0827, 80.2707, "Asia/Kolkata");
export const LONDON = choice("London", 51.5074, -0.1278, "Europe/London");
export const NEW_YORK = choice("New York", 40.7128, -74.006, "America/New_York");
export const SYDNEY = choice("Sydney", -33.8688, 151.2093, "Australia/Sydney");
/** Clocks here run almost three hours ahead of the Sun. */
export const KASHGAR = choice("Kashgar", 39.4704, 75.9898, "Asia/Shanghai");
/** The Sun does not rise here in December. */
export const LONGYEARBYEN = choice("Longyearbyen", 78.2232, 15.6267, "Arctic/Longyearbyen");

export const PLACES = [CHENNAI, LONDON, NEW_YORK, SYDNEY, KASHGAR, LONGYEARBYEN];
