import { type Karana, karanaNameOf, type LimbKind } from "../panchangam/index.ts";
import type { Bilingual } from "./bilingual.ts";
import { KARANAS, nakshatraTerm, tithiTerm, yogaTerm } from "./terms.ts";

/** The name of a limb by its number in the engine. A karana is numbered from 1 to 60. */
export function limbTerm(limb: LimbKind, number: number): Bilingual {
  switch (limb) {
    case "tithi":
      return tithiTerm(number);
    case "nakshatra":
      return nakshatraTerm(number);
    case "yoga":
      return yogaTerm(number);
    case "karana":
      if (!Number.isInteger(number) || number < 1 || number > 60) {
        throw new RangeError(`not a karana: ${number}`);
      }
      return KARANAS[karanaNameOf(number as Karana)];
  }
}
