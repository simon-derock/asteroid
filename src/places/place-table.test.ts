import { describe, expect, it } from "vitest";
import { readPlaceTable } from "./place-table.ts";

// "#" is 0 and "$" is 1. Coordinates are three digits in base 90: all first digits, then the rest.
const SMALL = {
  version: "2026-12-23",
  areas: ["|India|இந்தியா", "0|Tamil Nadu|தமிழ்நாடு"],
  groups: ["1|Asia/Kolkata|2|9919|78119"],
  names: ["Madurai|மதுரை|Madura", "Melur"],
  latitude: "#####$",
  longitude: "###$#$",
  size: "`#",
};

describe("DATA-004 place data is checked when it is read", () => {
  it("reads names, areas, zones and coordinates", () => {
    const table = readPlaceTable(SMALL);
    expect(table.english).toEqual(["Madurai", "Melur"]);
    expect(table.tamil).toEqual(["மதுரை", ""]);
    expect(table.others).toEqual(new Map([[0, ["Madura"]]]));
    expect([...table.latitude]).toEqual([9.919, 9.92]);
    expect([...table.longitude]).toEqual([78.119, 78.119 + 0.091].map((x) => Number(x.toFixed(3))));
    expect([...table.size]).toEqual([60, 0]);
    expect(table.groups[0]?.area.parent?.tamil).toBe("இந்தியா");
  });

  it.each([
    ["nothing", null],
    ["a missing part", { ...SMALL, size: undefined }],
    ["a size too few", { ...SMALL, size: "`" }],
    ["a digit too few", { ...SMALL, latitude: "#####" }],
    ["a character that is no digit", { ...SMALL, size: "\\#" }],
    ["an unknown area", { ...SMALL, groups: ["2|Asia/Kolkata|2|9919|78119"] }],
    ["an area before its parent", { ...SMALL, areas: ["1|Tamil Nadu|", "|India|"] }],
    ["a place without a group", { ...SMALL, groups: ["1|Asia/Kolkata|1|9919|78119"] }],
    ["more places than names", { ...SMALL, groups: ["1|Asia/Kolkata|3|9919|78119"] }],
    ["an impossible latitude", { ...SMALL, groups: ["1|Asia/Kolkata|2|90000|78119"] }],
    ["a missing coordinate", { ...SMALL, groups: ["1|Asia/Kolkata|2|9919"] }],
    ["a place without a name", { ...SMALL, names: ["Madurai", "|மேலூர்"] }],
  ])("refuses %s", (_, json) => {
    expect(() => readPlaceTable(json)).toThrow(RangeError);
  });
});
