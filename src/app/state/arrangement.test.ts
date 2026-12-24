import { describe, expect, it } from "vitest";
import type { Placement } from "../../present/contract.ts";
import { free, lift, placementOf, put, standingIn, targetSign, wish } from "./arrangement.ts";

const jupiter: Placement = { body: "jupiter", chart: "D1", sign: 4, wish: "must" };
const rahu: Placement = { body: "rahu", chart: "D1", sign: 11, wish: "prefer" };

describe("arrangement", () => {
  it("BOARD-001 places pieces on an empty board and leaves out the others", () => {
    const board = put([], jupiter);
    expect(board).toEqual([jupiter]);
    expect(standingIn(board, "D1", 4)).toEqual([{ body: "jupiter", wish: "must" }]);
    expect(standingIn(board, "D1", 5)).toEqual([]);
  });

  it("BOARD-001 moves a piece that is already in the chart instead of adding a second one", () => {
    const board = put([jupiter, rahu], { ...jupiter, sign: 9 });
    expect(board).toEqual([{ ...jupiter, sign: 9 }, rahu]);
  });

  it("BOARD-006 keeps one square for each chart, so D1 and D9 can both be chosen", () => {
    const fine: Placement = { ...jupiter, chart: "D9", sign: 7 };
    const board = put(put([], jupiter), fine);
    expect(placementOf(board, "jupiter", "D1")).toEqual(jupiter);
    expect(placementOf(board, "jupiter", "D9")).toEqual(fine);
    expect(placementOf(board, "jupiter", "D10")).toBeUndefined();
  });

  it("BOARD-004 draws Ketu opposite Rahu in every chart, with the same wish", () => {
    for (const chart of ["D1", "D9", "D10"] as const) {
      const board = put([], { ...rahu, chart });
      expect(standingIn(board, chart, 11)).toEqual([{ body: "rahu", wish: "prefer" }]);
      expect(standingIn(board, chart, 5)).toEqual([{ body: "ketu", wish: "prefer" }]);
    }
  });

  it("BOARD-004 moves the pair when it is lifted by Ketu", () => {
    const held = lift("ketu", "D1");
    expect(held).toEqual({ piece: "rahu", end: "ketu", from: "D1" });
    expect(targetSign(held, 1)).toBe(7);
    expect(targetSign(lift("rahu"), 1)).toBe(1);
  });

  it("BOARD-007 sets a piece to must, to prefer, and free again", () => {
    const softer = wish([jupiter, rahu], "jupiter", "D1", "prefer");
    expect(softer).toEqual([{ ...jupiter, wish: "prefer" }, rahu]);
    expect(wish(softer, "jupiter", "D1", "must")).toEqual([jupiter, rahu]);
    expect(free(softer, "jupiter", "D1")).toEqual([rahu]);
    expect(free(softer, "jupiter", "D9")).toEqual(softer);
  });
});
