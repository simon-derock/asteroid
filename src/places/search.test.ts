import { readFileSync } from "node:fs";
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { findZone, readZoneData } from "../units/zone-index.ts";
import {
  type FoundPlace,
  findPlaces,
  type Language,
  readPlaceData,
  searchPlaces,
} from "./index.ts";
import { slowSearch } from "./testing/slow-search.ts";

const read = (path: string): unknown => JSON.parse(readFileSync(path, "utf8"));
const FILE = read("data/places/places.json") as { names: readonly string[] };
const DATA = readPlaceData(FILE);

const search = (text: string, language: Language = "en"): readonly FoundPlace[] =>
  searchPlaces(DATA, text, language);
const first = (text: string, language: Language = "en"): string => {
  const [place] = search(text, language);
  return place ? `${place.name} | ${place.detail}` : "";
};

describe("TIME-001 the place people mean comes first", () => {
  it.each([
    ["Madurai", "Madurai | Madurai, Tamil Nadu, India"],
    ["mad", "Madurai | Madurai, Tamil Nadu, India"],
    ["che", "Chennai | Chennai, Tamil Nadu, India"],
    ["Madras", "Chennai | Chennai, Tamil Nadu, India"],
    ["trichy", "Tiruchirappalli | Tiruchirappalli, Tamil Nadu, India"],
    ["TANJORE", "Thanjavur | Thanjavur, Tamil Nadu, India"],
    ["ooty", "Ooty | Nilgiris, Tamil Nadu, India"],
    ["  theni ", "Theni | Theni, Tamil Nadu, India"],
    ["salem", "Salem | Salem, Tamil Nadu, India"],
    ["salem oregon", "Salem | Oregon, United States"],
    ["bombay", "Mumbai | Maharashtra, India"],
    ["lon", "London | England, United Kingdom"],
    ["sin", "Singapore | Singapore"],
    ["New York", "New York | New York, United States"],
    ["zurich", "Zürich | Zurich, Switzerland"],
    ["h", "Hosur | Krishnagiri, Tamil Nadu, India"],
  ])("%j", (text, expected) => {
    expect(first(text)).toBe(expected);
  });

  it.each([
    ["Madhurrai", "Madurai"],
    ["Kolkatta", "Kolkata"],
    ["Coimbatroe", "Coimbatore"],
    ["Thirunelveli", "Tirunelveli"],
    ["Kancheepuram", "Kanchipuram"],
  ])("%s is spelled differently and still finds %s", (text, name) => {
    expect(search(text)[0]?.name).toBe(name);
  });

  it("finds a village by its district when the name alone is common", () => {
    const places = search("Pudur Erode");
    expect(places).toHaveLength(10);
    for (const place of places) {
      expect(place.name).toBe("Pudur");
      expect(place.detail).toMatch(/Erode, Tamil Nadu, India$/);
    }
    expect(search("kottur, trichy")[0]?.detail).toContain("Tiruchirappalli");
  });

  it("tells places with one name apart", () => {
    const places = findPlaces(DATA, "Pudur", "en");
    expect(places.length).toBeGreaterThan(400);
    const texts = places.map((place) => place.detail);
    // Only neighbours that round to the same distance and direction are left.
    expect(texts.length - new Set(texts).size).toBeLessThan(places.length / 50);
    expect(new Set(places.map((place) => place.id)).size).toBe(places.length);
  });

  it("says by which other name a place was found", () => {
    expect(search("madras")[0]).toMatchObject({ name: "Chennai", otherName: "Madras" });
    expect(search("chennai")[0]).not.toHaveProperty("otherName");
    expect(search("madras", "ta")[0]).not.toHaveProperty("otherName");
  });

  it.each(["", "   ", "!?", "்", "北京", "xqzxqzxqz"])("finds nothing for %j", (text) => {
    expect(search(text)).toEqual([]);
    expect(findPlaces(DATA, text, "en")).toEqual([]);
  });

  it("keeps to the limit", () => {
    expect(searchPlaces(DATA, "a", "en", 3)).toHaveLength(3);
    expect(searchPlaces(DATA, "a", "en", 4).slice(0, 3)).toEqual(searchPlaces(DATA, "a", "en", 3));
  });
});

describe("L10N-001 Tamil text and Tamil results", () => {
  it.each([
    ["மதுரை", "மதுரை"],
    ["ம", "மதுரை"],
    ["சென", "சென்னை"],
    ["சென்", "சென்னை"],
    ["ெசன்", "சென்னை"],
    ["கோவை", "கோயம்புத்தூர்"],
    ["திருச்சி", "திருச்சிராப்பள்ளி"],
    ["லண்டன்", "இலண்டன்"],
    ["இலண்டன்", "இலண்டன்"],
    ["ராமநாதபுரம்", "இராமநாதபுரம்"],
    ["சேலம்".normalize("NFD"), "சேலம்"],
    ["madurai", "மதுரை"],
  ])("%s finds %s", (text, name) => {
    expect(search(text, "ta")[0]).toMatchObject({ name, nameLanguage: "ta" });
  });

  it.each([
    ["கயத்தாறு", "Kayattar"],
    ["அவினாசி", "Avinashi"],
    ["தேனி", "Theni"],
  ])("%s finds %s by its sound", (text, name) => {
    expect(search(text)[0]?.name).toBe(name);
  });

  it("never mixes English into a Tamil detail, and marks an English name", () => {
    for (const text of ["pudur", "a", "k", "san", "தேனி", "பு", "new", "oslo"]) {
      for (const place of search(text, "ta")) {
        expect(place.detail).not.toMatch(/[a-z]/i);
        expect(place.nameLanguage).toBe(/[\u0b80-\u0bff]/.test(place.name) ? "ta" : "en");
      }
    }
  });
});

describe("ASK-004 a name is looked up whole", () => {
  it.each([
    ["Madurai", "Madurai"],
    ["மதுரை", "Madurai"],
    ["madras", "Chennai"],
    ["Thiruvannamalai", "Tiruvannamalai"],
    ["கயத்தாறு", "Kayattar"],
    ["தேனி", "Theni"],
  ])("%s", (text, name) => {
    expect(findPlaces(DATA, text, "en")[0]?.name).toBe(name);
  });

  it.each(["Kumbak", "Coimb", "ஜூபிடர்", "good"])("%s is not a place", (text) => {
    expect(findPlaces(DATA, text, "en")).toEqual([]);
  });

  it("puts the largest place first and keeps the others", () => {
    const details = findPlaces(DATA, "London", "en").map((place) => place.detail);
    expect(details[0]).toBe("England, United Kingdom");
    expect(details).toContain("Ontario, Canada");
  });
});

describe("the fast search equals looking at every name", () => {
  const id = (place: number): string =>
    `${DATA.latitude[place]},${DATA.longitude[place]},${DATA.english[place]}`;
  const same = (text: string): void => {
    expect(search(text).map((place) => place.id)).toEqual(slowSearch(DATA, text, 10).map(id));
  };

  it("for the shortest texts", () => {
    for (const text of ["a", "c", "h", "k", "w", "z", "th", "க", "ஹ", "மு"]) same(text);
  });

  it("for a text that is one name of a place and the beginning of another", () => {
    same("Vishāk");
  });

  it("for beginnings of real names, some with a wrong letter", async () => {
    const names = FILE.names
      .flatMap((line) => line.split("|"))
      .filter((name) => /^\S+$/.test(name));
    const typed = fc
      .tuple(fc.constantFrom(...names), fc.nat(), fc.nat(), fc.constantFrom("", "", "a", "k", "ர"))
      .map(([name, cut, at, wrong]) => {
        const text = name.slice(0, 1 + (cut % name.length));
        const i = at % text.length;
        return wrong === "" ? text : text.slice(0, i) + wrong + text.slice(i + 1);
      });
    await fc.assert(fc.property(typed, same), { numRuns: 60 });
  }, 60_000);
});

it("TIME-001 every place has a time zone the app can use", () => {
  const zones = readZoneData(read("data/zones/zones.json"));
  for (const zone of new Set(DATA.groups.map((group) => group.zone))) {
    expect(findZone(zones, zone), zone).toBeDefined();
    expect(zone).not.toBe("Factory");
  }
});
