import type { BoardChart, BodyId, SignNumber } from "./contract.ts";
import type { HouseOrigin, SkyFact } from "./sky-facts.ts";
import type { PieceId } from "./terms.ts";

type Dignity = "exalted" | "own" | "debilitated";

/** What a rule asked. `Condition` of `src/rules` fits. */
export type AskedCondition =
  | { readonly kind: "all" | "any" | "atLeast" | "not" }
  | { readonly kind: "inSign"; readonly body: PieceId; readonly chart: BoardChart }
  | { readonly kind: "inHouse"; readonly body: BodyId; readonly from: HouseOrigin }
  | { readonly kind: "together"; readonly bodies: readonly BodyId[] }
  | { readonly kind: "aspects"; readonly from: BodyId; readonly to: BodyId | number }
  | { readonly kind: "ownsHouse"; readonly body: BodyId; readonly houses: readonly number[] }
  | { readonly kind: "dignity"; readonly body: BodyId; readonly oneOf: readonly Dignity[] }
  | { readonly kind: "clearOfSun"; readonly body: BodyId }
  | {
      readonly kind: "panchangam";
      readonly limb: "vaaram" | "tithi" | "nakshatra" | "yoga" | "karana";
    }
  | { readonly kind: "starCount" | "dayPart" }
  | { readonly kind: "tamilDate"; readonly month: number };

/** What the engine saw. `Values` of `src/rules` fits. */
export type SeenValues =
  | { readonly kind: "parts" | "aspects" }
  | { readonly kind: "inSign"; readonly sign: number }
  | { readonly kind: "inHouse"; readonly house: number }
  | { readonly kind: "together"; readonly signs: readonly { readonly sign: number }[] }
  | { readonly kind: "ownsHouse"; readonly owned: readonly number[] }
  | { readonly kind: "dignity"; readonly sign: number; readonly dignities: readonly Dignity[] }
  | { readonly kind: "clearOfSun"; readonly limit: number }
  | { readonly kind: "panchangam"; readonly value: number }
  | { readonly kind: "starCount"; readonly count: number }
  | { readonly kind: "dayPart"; readonly part: number }
  | { readonly kind: "tamilDate"; readonly day: number };

/** A judged rule. `Trace` of `src/rules` fits as it is. */
export interface JudgedCondition {
  readonly condition: AskedCondition;
  /** The planets that the rule names by a house they rule. `condition` has them by name. */
  readonly lords?: readonly { readonly house: number; readonly planet: BodyId }[];
  readonly holds: boolean;
  readonly values: SeenValues;
  readonly of: readonly JudgedCondition[];
}

/**
 * The facts that make a rule hold, in the order of the rule (POS-003). A part that does not hold is
 * no reason, even if something inside it does. What stands under a "not" is not there, and a
 * debilitated planet is not named, so both are left out.
 */
export function reasonsOf(judged: JudgedCondition): readonly SkyFact[] {
  if (!judged.holds || judged.condition.kind === "not") return [];
  if (judged.of.length > 0) return judged.of.flatMap(reasonsOf);
  const fact = factOf(judged.condition, judged.values);
  if (fact === undefined) return [];
  const lords = (judged.lords ?? []).map(
    ({ house, planet }): SkyFact => ({ kind: "ownsHouse", body: planet, houses: [house] }),
  );
  return [...lords, fact];
}

function factOf(asked: AskedCondition, seen: SeenValues): SkyFact | undefined {
  switch (asked.kind) {
    case "all":
    case "any":
    case "atLeast":
    case "not":
      return undefined;
    case "inSign": {
      const { sign } = seenAs(seen, "inSign");
      return { kind: "inSign", piece: asked.body, chart: asked.chart, sign: sign as SignNumber };
    }
    case "inHouse": {
      const { house } = seenAs(seen, "inHouse");
      return { kind: "inHouse", body: asked.body, from: asked.from, house };
    }
    case "together": {
      const sign = seenAs(seen, "together").signs[0]?.sign as SignNumber;
      return { kind: "together", bodies: asked.bodies, chart: "D1", sign };
    }
    case "aspects":
      return typeof asked.to === "number"
        ? { kind: "aspectsHouse", from: asked.from, house: asked.to }
        : { kind: "aspectsBody", from: asked.from, to: asked.to };
    case "ownsHouse": {
      const { owned } = seenAs(seen, "ownsHouse");
      const houses = owned.filter((house) => asked.houses.includes(house));
      return { kind: "ownsHouse", body: asked.body, houses };
    }
    case "dignity": {
      const { sign, dignities } = seenAs(seen, "dignity");
      const dignity = (["exalted", "own"] as const).find(
        (one) => asked.oneOf.includes(one) && dignities.includes(one),
      );
      if (dignity === undefined) return undefined;
      return { kind: "dignity", body: asked.body, sign: sign as SignNumber, dignity };
    }
    case "clearOfSun":
      // The Sun, Rahu and Ketu have no limit, so there is nothing to say about them.
      return seenAs(seen, "clearOfSun").limit > 0
        ? { kind: "clearOfSun", body: asked.body }
        : undefined;
    case "panchangam":
      return {
        kind: "limb",
        value: { limb: asked.limb, number: seenAs(seen, "panchangam").value },
      };
    case "starCount":
      return { kind: "starCount", count: seenAs(seen, "starCount").count };
    case "tamilDate":
      return { kind: "tamilDate", month: asked.month, day: seenAs(seen, "tamilDate").day };
    // Only used inside the engine, to leave times out. They are never named (POS-008).
    case "dayPart":
      return undefined;
  }
}

function seenAs<K extends SeenValues["kind"]>(seen: SeenValues, kind: K) {
  if (seen.kind !== kind) throw new TypeError(`${kind} was judged by ${seen.kind}`);
  return seen as Extract<SeenValues, { kind: K }>;
}
