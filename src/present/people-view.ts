import type { Sign } from "../units/angle.ts";
import type { Bilingual } from "./bilingual.ts";
import type { BodyId, Language, SharedView, SignNumber } from "./contract.ts";
import { rarityOf } from "./numbers.ts";
import type { CalendarDate } from "./phrasebook.ts";
import { phrasesIn } from "./phrases.ts";
import type { SkyFact } from "./sky-facts.ts";

/** One thing that is true of two charts. `SharedFeature` of `src/fame` fits. */
export type SharedFeature =
  | {
      readonly kind: "inSign";
      readonly chart: "D1" | "D9";
      readonly sign: Sign;
      readonly bodies: readonly BodyId[];
    }
  /** In the same sign in D1 and in D9. */
  | { readonly kind: "inBothCharts"; readonly sign: Sign; readonly body: BodyId }
  | {
      readonly kind: "placements";
      readonly placements: readonly {
        readonly chart: "D1" | "D9";
        readonly body: BodyId;
        readonly sign: Sign;
      }[];
    };

/** A match of `src/fame`, with where the user's side comes from. */
export interface SharedInput {
  readonly person: {
    readonly id: string;
    readonly name: Bilingual;
    readonly knownFor: readonly Bilingual[];
    /** `YYYY-MM-DD` */
    readonly born: string;
  };
  readonly shared: SharedFeature;
  /** `have` of the `known` people for whom this can be told have it too. */
  readonly rarity: { readonly have: number; readonly known: number };
  readonly with: "birth" | "board";
  /** The name of the collection. */
  readonly source: Bilingual;
}

/** States what is shared and nothing more (FAME-005). */
export function sharedView(input: SharedInput, language: Language): SharedView {
  const { person, rarity } = input;
  const phrases = phrasesIn(language);
  const facts = factsOf(input.shared).map(phrases.fact);
  return {
    id: person.id,
    person: person.name[language],
    born: phrases.date(dateOf(person.born)),
    known: person.knownFor.map((work) => work[language]).join(", "),
    shared: input.with === "birth" ? phrases.inBothCharts(facts) : phrases.onBoardAndInChart(facts),
    rarity: phrases.rarity(rarityOf(rarity.have, rarity.known)),
    source: input.source[language],
  };
}

function dateOf(born: string): CalendarDate {
  const [year = 0, month = 0, day = 0] = born.split("-").map(Number);
  return { year, month, day };
}

function factsOf(shared: SharedFeature): readonly SkyFact[] {
  switch (shared.kind) {
    case "inBothCharts":
      return [{ kind: "vargottama", body: shared.body, sign: shared.sign as SignNumber }];
    case "placements":
      return shared.placements.map(({ chart, body, sign }) => inSign(body, chart, sign));
    case "inSign": {
      const { bodies, chart, sign } = shared;
      return bodies.length > 1
        ? [{ kind: "together", bodies, chart, sign: sign as SignNumber }]
        : bodies.map((body) => inSign(body, chart, sign));
    }
  }
}

const inSign = (piece: BodyId, chart: "D1" | "D9", sign: Sign): SkyFact => ({
  kind: "inSign",
  piece,
  chart,
  sign: sign as SignNumber,
});
