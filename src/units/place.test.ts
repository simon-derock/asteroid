import { expect, it } from "vitest";
import { place } from "./place.ts";

it("keeps valid coordinates, including the poles and the date line", () => {
  expect(place(13.0827, 80.2707)).toEqual({ latitude: 13.0827, longitude: 80.2707 });
  expect(place(-90, 180)).toEqual({ latitude: -90, longitude: 180 });
});

it.each([
  [90.0001, 0],
  [0, -180.0001],
  [Number.NaN, 0],
  [0, Number.NaN],
])("refuses %s, %s", (latitude, longitude) => {
  expect(() => place(latitude, longitude)).toThrow(RangeError);
});
