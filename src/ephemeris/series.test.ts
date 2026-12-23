import * as fc from "fast-check";
import { expect, it } from "vitest";
import { type Series, valueAt } from "./series.ts";

const PIECE_MS = 1000;

/** The textbook definition, T_k(x) = cos(k acos x). Slow and obviously right. */
function slowValueAt(series: Series, sinceEpochMs: number): number {
  const piece = Math.floor(sinceEpochMs / series.pieceMs);
  const x = (2 * (sinceEpochMs - piece * series.pieceMs)) / series.pieceMs - 1;
  const own = series.coefficients.subarray(piece * series.terms, (piece + 1) * series.terms);
  return own.reduce((sum, coefficient, k) => sum + coefficient * Math.cos(k * Math.acos(x)), 0);
}

it("EPH-002 sums a piece exactly as the definition does", async () => {
  const coefficient = fc.integer({ min: -1_000_000, max: 1_000_000 });
  await fc.assert(
    fc.property(
      fc
        .integer({ min: 2, max: 26 })
        .chain((terms) =>
          fc.tuple(
            fc.constant(terms),
            fc.array(coefficient, { minLength: 3 * terms, maxLength: 3 * terms }),
          ),
        ),
      fc.integer({ min: 0, max: 3 * PIECE_MS - 1 }),
      ([terms, coefficients], at) => {
        const series = { pieceMs: PIECE_MS, terms, coefficients: Float64Array.from(coefficients) };
        expect(valueAt(series, at)).toBeCloseTo(slowValueAt(series, at), 3);
      },
    ),
  );
});

it("NUM-002 gives the start of a piece to that piece and its end to the next", () => {
  // Two constant pieces, so the value tells which one was used.
  const series = { pieceMs: PIECE_MS, terms: 2, coefficients: Float64Array.of(5, 0, 9, 0) };
  expect([0, 999, 1000, 1001].map((at) => valueAt(series, at))).toEqual([5, 5, 9, 9]);
});
