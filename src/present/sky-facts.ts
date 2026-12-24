import type { BoardChart, BodyId, SignNumber } from "./contract.ts";
import type { PieceId } from "./terms.ts";

// What the engine found out about a moment, as plain values that can be put into words.

/** Where houses are counted from. `birthMoon` is the sign of the Moon at a birth. */
export type HouseOrigin = "lagnam" | "moon" | "sun" | "birthMoon";

/** One limb of the panchangam. Numbers count from 1 as in the engine, and vaaram 1 is Sunday. */
export interface LimbName {
  readonly limb: "vaaram" | "tithi" | "nakshatra" | "yoga" | "karana";
  readonly number: number;
}

/** A fact that may be shown. There is no way to write down a weakness here (POS-002). */
export type SkyFact =
  | {
      readonly kind: "inSign";
      readonly piece: PieceId;
      readonly chart: BoardChart;
      readonly sign: SignNumber;
    }
  | {
      readonly kind: "inHouse";
      readonly body: BodyId;
      readonly from: HouseOrigin;
      readonly house: number;
    }
  | {
      readonly kind: "together";
      readonly bodies: readonly BodyId[];
      readonly chart: BoardChart;
      readonly sign: SignNumber;
    }
  /** In one sign in both D1 and D9. */
  | { readonly kind: "vargottama"; readonly body: BodyId; readonly sign: SignNumber }
  | { readonly kind: "aspectsBody"; readonly from: BodyId; readonly to: BodyId }
  /** The house is counted from the Lagnam. */
  | { readonly kind: "aspectsHouse"; readonly from: BodyId; readonly house: number }
  | { readonly kind: "ownsHouse"; readonly body: BodyId; readonly houses: readonly number[] }
  | {
      readonly kind: "dignity";
      readonly body: BodyId;
      readonly sign: SignNumber;
      readonly dignity: "exalted" | "own";
    }
  | { readonly kind: "clearOfSun"; readonly body: BodyId }
  | { readonly kind: "limb"; readonly value: LimbName }
  /** From the owner's nakshatra, which is 1, to the Moon's. */
  | { readonly kind: "starCount"; readonly count: number }
  | { readonly kind: "tamilDate"; readonly month: number; readonly day: number };
