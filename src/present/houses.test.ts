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
      standing: ["Moon", "Jupiter", "Saturn"],
    });
    expect(seventh).toMatchObject({ sign: "Viruchigam", lord: "Mars", lordIn: 6, standing: [] });
    expect(housesOf(pieces, "ta")[0]).toMatchObject({ sign: "ரிஷபம்", lord: "சுக்கிரன்" });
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
