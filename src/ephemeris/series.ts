/**
 * A quantity over time, cut into pieces of equal length.
 * Inside a piece it is a sum of Chebyshev polynomials, stored one piece after another.
 */
export interface Series {
  readonly pieceMs: number;
  readonly terms: number;
  readonly coefficients: Float64Array;
}

/**
 * Hot path: called several times for every position.
 * The caller makes sure that the time is inside the series.
 */
export function valueAt(series: Series, sinceEpochMs: number): number {
  const { pieceMs, terms, coefficients } = series;
  const piece = Math.floor(sinceEpochMs / pieceMs);
  // Twice the position inside the piece, which runs from -1 to 1.
  const twice = (4 * (sinceEpochMs - piece * pieceMs)) / pieceMs - 2;
  const first = piece * terms;
  // Clenshaw's method: sums the polynomials without computing any of them.
  let next = 0;
  let afterNext = 0;
  for (let i = first + terms - 1; i > first; i--) {
    const current = twice * next - afterNext + (coefficients[i] as number);
    afterNext = next;
    next = current;
  }
  return (twice / 2) * next - afterNext + (coefficients[first] as number);
}
