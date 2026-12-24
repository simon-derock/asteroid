import { readFileSync } from "node:fs";
import { describe, it } from "vitest";
import { readPlaceData, searchPlaces } from "./index.ts";

// Run: npx vitest bench src/places
const FILE: unknown = JSON.parse(readFileSync("data/places/places.json", "utf8"));
const DATA = readPlaceData(FILE);

describe("places", () => {
  // The slowest kinds of text: a letter with two sounds, a wrong letter, and a district.
  it.for(["c", "a", "க", "Madhurrai", "Pudur Erode"])("search %s", async (text, { bench }) => {
    await bench(text, () => {
      searchPlaces(DATA, text, "ta");
    }).run();
  });

  it("read the data once", async ({ bench }) => {
    await bench("read", () => {
      readPlaceData(FILE);
    }).run({ iterations: 8, time: 0, warmupIterations: 2 });
  });
});
