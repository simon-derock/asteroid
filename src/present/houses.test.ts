import { describe, expect, it } from "vitest";
import type { PieceView, SignNumber } from "./contract.ts";
import { houseOf, housesOf, meetingsOf } from "./houses.ts";
import { PIECES, type PieceId } from "./terms.ts";

// An invented chart: Rishabam rises.
const SIGNS: Readonly<Record<PieceId, SignNumber>> = {
  lagnam: 2,
  sun: 10,
  moon: 2,
  mars: 7,
  mercury: 11,
  jupiter: 2,
  venus: 12,
  saturn: 2,
  rahu: 3,
  ketu: 9,
};
const pieces = (Object.keys(SIGNS) as PieceId[]).map(
  (body): PieceView => ({
    body,
    name: PIECES[body].en,
    shortName: PIECES[body].short.en,
    sign: SIGNS[body],
    degree: "",
    nakshatra: "",
    starLord: "",
  }),
);
const withoutLagnam = pieces.filter(({ body }) => body !== "lagnam");

const POINTS = [23, 25, 35, 30, 20, 35, 29, 27, 26, 29, 36, 22];

describe("CHART-002 the houses of a chart", () => {
  it("counts whole signs from the Lagnam, all the way around", () => {
    expect([2, 3, 12, 1].map((sign) => houseOf(sign as SignNumber, pieces))).toEqual([
      1, 2, 11, 12,
    ]);
    expect(housesOf(pieces, "en").map(({ house }) => house)).toEqual(
      Array.from({ length: 12 }, (_, at) => at + 1),
    );
  });

  it("names the sign, its lord, where the lord stands and who is in the house", () => {
    const [first, , , , , , seventh] = housesOf(pieces, "en");
    expect(first).toEqual({
      house: 1,
      sign: "Rishabam",
      lord: "Venus",
      lordIn: 11,
      standing: ["Mo", "Ju", "Sa"],
      // Mars aspects the 8th sign from its own, and no other planet reaches this one.
      seenBy: ["Ma"],
      points: 23,
    });
    expect(seventh).toMatchObject({ sign: "Viruchigam", lord: "Mars", lordIn: 6, standing: [] });
    expect(seventh?.seenBy).toEqual(["Mo", "Ju", "Sa"]);
    expect(housesOf(pieces, "ta")[0]).toMatchObject({ sign: "ரிஷபம்", lord: "சுக்கிரன்" });
  });

  it("CHART-006 counts the points as a separate calculation does, and always to 337", () => {
    // Counted in Python from the same verses, for this invented chart.
    const points = housesOf(pieces, "en").map((row) => row.points);
    expect(points).toEqual(POINTS);
    expect(points.reduce((sum, one) => sum + one, 0)).toBe(337);
  });

  it("CHART-006 gives Rahu and Ketu no aspect", () => {
    const seen = new Set(housesOf(pieces, "en").flatMap((row) => row.seenBy));
    expect(seen).toEqual(new Set(["Su", "Mo", "Ma", "Me", "Ju", "Ve", "Sa"]));
  });

  it("has no houses without a Lagnam", () => {
    expect(housesOf(withoutLagnam, "en")).toEqual([]);
    expect(houseOf(1, withoutLagnam)).toBeUndefined();
  });

  it("lists planets that share a sign, and leaves the Lagnam out", () => {
    expect(meetingsOf(pieces, "en")).toEqual([
      { sign: "Rishabam", house: 1, names: ["Moon", "Jupiter", "Saturn"] },
    ]);
    expect(meetingsOf(withoutLagnam, "en")[0]).toMatchObject({ house: undefined });
    // The Lagnam with one planet is not a meeting of two planets.
    const alone = pieces.filter(({ body }) => body === "lagnam" || body === "moon");
    expect(meetingsOf(alone, "en")).toEqual([]);
  });
});
