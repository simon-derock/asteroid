import type { BoardChart, SignNumber, ViewChart } from "../present/contract.ts";
import type { Piece } from "./sense.ts";

/** Accepted spellings of one term in both scripts, the approved form first. */
export type Spellings = readonly string[];

/**
 * The names a question can use. They come from the glossary, never from this folder: this is the
 * part of `AcceptedNames` in src/present that a question needs.
 */
export interface Names {
  readonly pieces: Readonly<Record<Piece, Spellings>>;
  readonly signs: Readonly<Record<SignNumber, Spellings>>;
  /** Twenty-seven, Ashwini first. */
  readonly nakshatras: readonly Spellings[];
  /** Twelve, Chithirai first. */
  readonly tamilMonths: readonly Spellings[];
  /** Twelve, January first. */
  readonly calendarMonths: readonly Spellings[];
  /** Seven, Sunday first. */
  readonly weekdays: readonly Spellings[];
  readonly charts: Readonly<Record<ViewChart, Spellings>>;
}

export const BOARD_CHARTS: readonly BoardChart[] = ["D1", "D9", "D10"];
