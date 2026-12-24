import { describe, expect, it } from "vitest";
import type { SignNumber } from "../../present/contract.ts";
import { cellOf, neighbour, opposite, SIGNS } from "./ring.ts";

describe("ring", () => {
  it("CHART-002 puts Meenam top left and the other signs clockwise around an open middle", () => {
    const grid = Array.from({ length: 4 }, () => [0, 0, 0, 0]);
    for (const sign of SIGNS) {
      const { row, column } = cellOf(sign);
      (grid[row - 1] ?? [])[column - 1] = sign;
    }
    expect(grid).toEqual([
      [12, 1, 2, 3],
      [11, 0, 0, 4],
      [10, 0, 0, 5],
      [9, 8, 7, 6],
    ]);
  });

  it("BOARD-004 finds the opposite sign, and the opposite of that is the sign itself", () => {
    expect(opposite(1)).toBe(7);
    expect(opposite(6)).toBe(12);
    expect(opposite(7)).toBe(1);
    expect(opposite(12)).toBe(6);
    for (const sign of SIGNS) expect(opposite(opposite(sign))).toBe(sign);
  });

  it("BOARD-008 reaches every square with the arrow keys alone", () => {
    const seen = new Set<SignNumber>([12]);
    for (const sign of seen) {
      for (const key of ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"]) {
        const next = neighbour(sign, key);
        if (next) seen.add(next);
      }
    }
    expect(seen.size).toBe(12);
  });

  it("BOARD-008 jumps over the open middle, stops at the edge and ignores other keys", () => {
    expect(neighbour(11, "ArrowRight")).toBe(4);
    expect(neighbour(1, "ArrowDown")).toBe(8);
    expect(neighbour(12, "ArrowUp")).toBeUndefined();
    expect(neighbour(6, "ArrowRight")).toBeUndefined();
    expect(neighbour(6, "a")).toBeUndefined();
  });
});
