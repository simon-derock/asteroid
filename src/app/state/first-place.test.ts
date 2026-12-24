import { expect, it } from "vitest";
import { findPlaces, readPlaceData } from "../../places/index.ts";
import { FIRST_PLACE } from "./first-place.ts";

it("TIME-001 starts at Chennai exactly as the place data records it", async () => {
  const [load] = Object.values(import.meta.glob("../../../data/places/places.json"));
  const file = (await load?.()) as { readonly default: unknown };
  const data = readPlaceData(file.default);
  for (const language of ["ta", "en"] as const) {
    expect(findPlaces(data, "Chennai", language)[0]).toMatchObject(FIRST_PLACE[language]);
  }
});
