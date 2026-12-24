import { describe, expect, it } from "vitest";
import { areaOf, placeText } from "./place-text.ts";

describe("placeText", () => {
  it.each([
    ["Kumbakonam", "Thanjavur, Tamil Nadu, India", "Kumbakonam, Thanjavur, Tamil Nadu, India"],
    ["Thanjavur", "Thanjavur, Tamil Nadu, India", "Thanjavur, Tamil Nadu, India"],
    ["Singapore", "Singapore", "Singapore"],
    ["Pudur", "3 km north of Erode, Tamil Nadu", "Pudur, 3 km north of Erode, Tamil Nadu"],
    ["Salem", "", "Salem"],
  ])("names %s in %s once", (name, detail, text) => {
    expect(placeText({ name, detail })).toBe(text);
  });

  it("keeps an area that only begins like the name", () => {
    expect(areaOf({ name: "York", detail: "Yorkshire, United Kingdom" })).toBe(
      "Yorkshire, United Kingdom",
    );
  });
});
