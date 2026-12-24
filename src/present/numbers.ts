import type { Rarity } from "./phrasebook.ts";

// Number work that both languages share.

/** Whole numbers with commas as in India: 1,234 and 12,34,567. */
export function grouped(value: number): string {
  const digits = String(value);
  if (digits.length <= 3) return digits;
  const head = digits.slice(0, -3).replace(/\B(?=(?:\d{2})+$)/g, ",");
  return `${head},${digits.slice(-3)}`;
}

export interface LengthParts {
  readonly days: number;
  readonly hours: number;
  readonly minutes: number;
}

/** The two largest parts. Minutes mean little beside days, so they are left out there. */
export function lengthParts(minutes: number): LengthParts {
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  return { days, hours, minutes: days > 0 ? 0 : minutes % 60 };
}

/**
 * "1 in 100" for rare things and "3 in 10" for common ones. `having` counts the people in the
 * collection who share the feature, out of `total`.
 */
export function rarityOf(having: number, total: number): Rarity {
  if (!Number.isInteger(having) || !Number.isInteger(total) || having < 1 || having > total) {
    throw new RangeError(`not a share of a collection: ${having} of ${total}`);
  }
  if (total % having === 0) return { having: 1, among: total / having, exact: true };
  const oneIn = total / having;
  if (oneIn >= 10) return { having: 1, among: twoDigits(oneIn), exact: false };
  const inTen = (10 * having) / total;
  return { having: Math.round(inTen), among: 10, exact: Number.isInteger(inTen) };
}

/** 137 becomes 140. More digits would claim more than a collection of people can tell. */
function twoDigits(value: number): number {
  const step = 10 ** (Math.floor(Math.log10(value)) - 1);
  return Math.round(value / step) * step;
}
