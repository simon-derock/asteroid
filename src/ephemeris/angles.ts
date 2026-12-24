import { wrapMas } from "../units/angle.ts";

export const MAS_PER_RADIAN = (180 * 3_600_000) / Math.PI;

/** 2^20. A whole angle needs 31 bits, so this many parts of one always fit in a number. */
const PARTS = 1_048_576;

/**
 * Wraps into one turn and keeps the fraction, cut to whole parts so that adding it back is exact.
 * Otherwise an angle just below a full circle could round up to one.
 */
export function wrapExact(value: number): number {
  const fraction = value - Math.floor(value);
  return wrapMas(value) + Math.floor(fraction * PARTS) / PARTS;
}
