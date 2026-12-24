import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { Placement, SignNumber } from "../../present/contract.ts";
import { BOARD_CHARTS, PIECES } from "./arrangement.ts";
import { fromLink, toLink } from "./link.ts";

const board = fc.uniqueArray(
  fc.record({
    body: fc.constantFrom(...PIECES),
    chart: fc.constantFrom(...BOARD_CHARTS),
    sign: fc.integer({ min: 1, max: 12 }).map((n) => n as SignNumber),
    wish: fc.constantFrom("must" as const, "prefer" as const),
  }),
  { selector: (p) => `${p.body} ${p.chart}` },
);

describe("link", () => {
  it("BOARD-010 writes a board in a few characters", () => {
    const kept: Placement = { body: "jupiter", chart: "D1", sign: 4, wish: "must" };
    const liked: Placement = { body: "rahu", chart: "D9", sign: 12, wish: "prefer" };
    expect(toLink([[kept, liked]])).toBe("1.jua04m.rab12p");
    expect(toLink([[]])).toBe("1.");
    expect(toLink([[kept], [{ ...kept, sign: 5 }]])).toBe("1.jua04m~jua05m");
  });

  it("BOARD-010 gives back every board it wrote, in characters that are safe in an address", async () => {
    await fc.assert(
      fc.property(fc.array(board, { minLength: 1, maxLength: 12 }), (boards) => {
        const link = toLink(boards);
        expect(link).toMatch(/^[a-z0-9.~]+$/);
        expect(fromLink(link)).toEqual(boards);
      }),
    );
  });

  it("BOARD-010 leaves out whatever else a placement carries, such as a date", () => {
    const placement: Placement = { body: "moon", chart: "D1", sign: 2, wish: "must" };
    const careless = { ...placement, date: "2026-12-24", time: "05:00", place: "Chennai" };
    expect(toLink([[careless]])).toBe("1.moa02m");
  });

  it("BOARD-010 refuses a damaged link instead of showing half a board", () => {
    const damaged = ["", "1", "2.jua04m", "1.jua04", "1.jua4m", "1.jua00m", "1.jua13m"];
    const unknown = ["1.xxa04m", "1.jud04m", "1.jua04x", "1.jua04m.", "1.jua04m.jua05m"];
    const long = `1.${Array(145).fill("jua04m").join("~")}`;
    for (const text of [...damaged, ...unknown, long]) expect(fromLink(text), text).toBeUndefined();
    expect(fromLink("1.jua12m")?.[0]?.[0]?.sign).toBe(12);
  });
});
