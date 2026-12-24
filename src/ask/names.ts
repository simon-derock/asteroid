import type { BoardChart } from "../present/contract.ts";
import type { AcceptedNames } from "../present/index.ts";

/** Accepted spellings of one term in both scripts, the approved form first. */
export type Spellings = readonly string[];

/** The names a question can use. They come from the glossary, never from this folder. */
export type Names = Pick<
  AcceptedNames,
  "pieces" | "signs" | "nakshatras" | "tamilMonths" | "calendarMonths" | "weekdays" | "charts"
>;

export const BOARD_CHARTS: readonly BoardChart[] = ["D1", "D9", "D10"];
