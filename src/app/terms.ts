import type { BodyId, ViewChart } from "../present/contract.ts";

/** A term as written in one language, with a form that fits a small square. */
export interface Term {
  readonly name: string;
  readonly short: string;
}

/** The astrological words the interface prints on squares, pieces and lists. */
export interface Terms {
  /** Twelve, Mesham first. */
  readonly signs: readonly Term[];
  readonly bodies: Readonly<Record<BodyId | "lagnam", Term>>;
  /** Twenty-seven, Ashwini first. */
  readonly nakshatras: readonly string[];
  readonly charts: Readonly<Record<ViewChart, string>>;
}
