import type { Board, PlaceChoice } from "../../present/contract.ts";
import type { Arrangement } from "./arrangement.ts";
import { addDays, addMonths } from "./dates.ts";

/** What the dates are for. */
export type Purpose =
  | { readonly kind: "any" }
  /**
   * Opening a shop or business (MUH-001). The nakshatra is the owner's, from 1 to 27. It is missing
   * until the user names it, and nothing is searched before that.
   */
  | { readonly kind: "opening"; readonly nakshatra?: number };

export type SpanName = "quarter" | "year" | "decade" | "own";

/** Where and when to look. Kept apart from the arrangement, because a shared link leaves it out. */
export interface Look {
  readonly place: PlaceChoice;
  readonly span: SpanName;
  readonly from: string;
  readonly to: string;
  readonly hours?: { readonly from: string; readonly to: string };
  readonly purpose: Purpose;
}

const MONTHS: Readonly<Record<Exclude<SpanName, "own">, number>> = {
  quarter: 3,
  year: 12,
  decade: 120,
};

/** A span that starts today and ends the day before the same date returns. */
export function spanFrom(
  today: string,
  span: Exclude<SpanName, "own">,
): Pick<Look, "span" | "from" | "to"> {
  return { span, from: today, to: addDays(addMonths(today, MONTHS[span]), -1) };
}

export function boardOf(arrangement: Arrangement, look: Look): Board {
  const { place, from, to, hours } = look;
  return { placements: arrangement, place, from, to, ...(hours ? { hours } : {}) };
}
