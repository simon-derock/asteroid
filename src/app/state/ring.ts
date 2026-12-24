import type { SignNumber } from "../../present/contract.ts";

// The South Indian chart: twelve fixed squares around a 4 by 4 grid, Meenam top left and the
// rest clockwise (CHART-002). The four cells in the middle stay open.

export const SIGNS: readonly SignNumber[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

export interface Cell {
  readonly row: 1 | 2 | 3 | 4;
  readonly column: 1 | 2 | 3 | 4;
}

const CELLS: Readonly<Record<SignNumber, Cell>> = {
  12: { row: 1, column: 1 },
  1: { row: 1, column: 2 },
  2: { row: 1, column: 3 },
  3: { row: 1, column: 4 },
  4: { row: 2, column: 4 },
  5: { row: 3, column: 4 },
  6: { row: 4, column: 4 },
  7: { row: 4, column: 3 },
  8: { row: 4, column: 2 },
  9: { row: 4, column: 1 },
  10: { row: 3, column: 1 },
  11: { row: 2, column: 1 },
};

export function cellOf(sign: SignNumber): Cell {
  return CELLS[sign];
}

const STEPS: Readonly<Record<string, readonly [row: number, column: number]>> = {
  ArrowUp: [-1, 0],
  ArrowDown: [1, 0],
  ArrowLeft: [0, -1],
  ArrowRight: [0, 1],
};

/** The square an arrow key leads to. It jumps over the open middle and stops at the edge. */
export function neighbour(sign: SignNumber, key: string): SignNumber | undefined {
  const step = STEPS[key];
  if (!step) return undefined;
  let { row, column }: { row: number; column: number } = CELLS[sign];
  for (;;) {
    row += step[0];
    column += step[1];
    if (row < 1 || row > 4 || column < 1 || column > 4) return undefined;
    const found = SIGNS.find((s) => CELLS[s].row === row && CELLS[s].column === column);
    if (found) return found;
  }
}

/** Seven signs on, counting the sign itself. Ketu is always there, seen from Rahu. */
export function opposite(sign: SignNumber): SignNumber {
  return (((sign + 5) % 12) + 1) as SignNumber;
}
