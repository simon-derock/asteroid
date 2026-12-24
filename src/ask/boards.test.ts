import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { Placement, SignNumber } from "../present/contract.ts";
import { MOST_BOARDS, placementsFor, type Wanted } from "./boards.ts";
import type { HouseNumber, Piece } from "./sense.ts";

const want = (piece: Piece, more: Partial<Wanted> & Pick<Wanted, "where">): Wanted => ({
  piece,
  chart: "D1",
  wish: "must",
  not: false,
  ...more,
});
const inHouse = (house: HouseNumber, from: Piece = "lagnam"): Wanted["where"] => ({
  kind: "houses",
  houses: [house],
  from,
});
const inSigns = (...signs: SignNumber[]): Wanted["where"] => ({ kind: "signs", signs });
const signs = (placements: readonly Placement[]) =>
  Object.fromEntries(placements.map(({ body, sign }) => [body, sign]));
const boardsOf = (...wanted: Wanted[]) => {
  const found = placementsFor([wanted]);
  return found === "tooMany" ? found : found.map(signs);
};

describe("placementsFor", () => {
  it("ASK-001 gives one board per Lagnam sign when a house has no Lagnam", () => {
    const boards = boardsOf(
      want("jupiter", { where: inHouse(1) }),
      want("venus", { where: inHouse(11) }),
    );
    expect(boards).toHaveLength(12);
    expect(boards[0]).toEqual({ lagnam: 1, jupiter: 1, venus: 11 });
    expect(boards[1]).toEqual({ lagnam: 2, jupiter: 2, venus: 12 });
    expect(boards[11]).toEqual({ lagnam: 12, jupiter: 12, venus: 10 });
  });

  it("ASK-001 gives one board when the Lagnam is named, or follows from a house and a sign", () => {
    expect(
      boardsOf(want("lagnam", { where: inSigns(1) }), want("saturn", { where: inHouse(10) })),
    ).toEqual([{ lagnam: 1, saturn: 10 }]);
    expect(
      boardsOf(want("jupiter", { where: inSigns(4) }), want("jupiter", { where: inHouse(4) })),
    ).toEqual([{ lagnam: 1, jupiter: 4 }]);
  });

  it("ASK-001 puts Rahu opposite the square asked for Ketu", () => {
    expect(boardsOf(want("ketu", { where: inSigns(3) }))).toEqual([{ rahu: 9 }]);
    expect(boardsOf(want("ketu", { where: inSigns(7) }))).toEqual([{ rahu: 1 }]);
    const pair = [want("rahu", { where: inHouse(1) }), want("ketu", { where: inHouse(7) })];
    expect(boardsOf(...pair)).toHaveLength(12);
    expect(
      boardsOf(want("rahu", { where: inHouse(1) }), want("ketu", { where: inHouse(2) })),
    ).toEqual([]);
  });

  it("ASK-001 keeps the charts apart", () => {
    const found = placementsFor([
      [
        want("jupiter", { where: inSigns(4) }),
        want("jupiter", { where: inSigns(12), chart: "D9", wish: "prefer" }),
      ],
    ]);
    expect(found).toEqual([
      [
        { body: "jupiter", chart: "D1", sign: 4, wish: "must" },
        { body: "jupiter", chart: "D9", sign: 12, wish: "prefer" },
      ],
    ]);
  });

  it("ASK-001 stops at the most boards that help", () => {
    const kendra: Wanted["where"] = { kind: "houses", houses: [1, 4, 7, 10], from: "lagnam" };
    expect(boardsOf(want("jupiter", { where: kendra }))).toHaveLength(MOST_BOARDS);
    const five: Wanted["where"] = { kind: "houses", houses: [1, 4, 5, 7, 10], from: "lagnam" };
    expect(boardsOf(want("jupiter", { where: five }))).toBe("tooMany");
  });

  it("ASK-001 equals trying every arrangement one by one", async () => {
    const pieces = ["jupiter", "rahu", "ketu", "lagnam"] as const;
    const numbers = fc.uniqueArray(fc.integer({ min: 1, max: 12 }), { minLength: 1, maxLength: 3 });
    const where = fc.oneof(
      numbers.map((all) => ({ kind: "signs", signs: all as SignNumber[] }) as const),
      fc
        .tuple(numbers, fc.constantFrom("lagnam", "jupiter", "ketu"))
        .map(([all, from]) => ({ kind: "houses", houses: all as HouseNumber[], from }) as const),
    );
    const wanted = fc
      .record({ piece: fc.constantFrom(...pieces), where, not: fc.boolean() })
      .map(({ piece, ...rest }) => want(piece, rest));
    await fc.assert(
      fc.property(fc.array(wanted, { minLength: 1, maxLength: 3 }), (wishes) => {
        const slow = byTryingAll(wishes);
        const fast = placementsFor([wishes]);
        if (slow.size > MOST_BOARDS) expect(fast).toBe("tooMany");
        else {
          const shown = fast === "tooMany" ? [] : fast.map((one) => shownBoard(signs(one)));
          expect(new Set(shown)).toEqual(slow);
        }
      }),
    );
  });
});

const ORDER = ["jupiter", "rahu", "lagnam"] as const;
const shownBoard = (board: Record<string, number>): string =>
  ORDER.flatMap((body) => (board[body] === undefined ? [] : [`${body}=${board[body]}`])).join(" ");

/** The slow twin: all 12 × 12 × 12 arrangements, kept when each wish reads true. */
function byTryingAll(wishes: readonly Wanted[]): Set<string> {
  const named = new Set<string>(
    wishes.flatMap(({ piece, where }) =>
      [piece, ...(where.kind === "houses" ? [where.from] : [])].map((one) =>
        one === "ketu" ? "rahu" : one,
      ),
    ),
  );
  const kept = new Set<string>();
  for (let number = 0; number < 12 ** 3; number += 1) {
    const board: Record<string, number> = {
      jupiter: (number % 12) + 1,
      rahu: (Math.floor(number / 12) % 12) + 1,
      lagnam: Math.floor(number / 144) + 1,
    };
    const signAt = (piece: string) =>
      piece === "ketu" ? (((board.rahu ?? 0) + 5) % 12) + 1 : (board[piece] ?? 0);
    const fits = wishes.every(({ piece, where, not }) => {
      const at = signAt(piece);
      if (where.kind === "signs") return where.signs.some((one) => one === at) !== not;
      return (
        where.houses.some((house) => ((signAt(where.from) - 1 + house - 1) % 12) + 1 === at) !== not
      );
    });
    if (!fits) continue;
    const shown = Object.fromEntries(Object.entries(board).filter(([body]) => named.has(body)));
    kept.add(shownBoard(shown));
  }
  return kept;
}
