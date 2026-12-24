import type { LocalClock } from "../panchangam/index.ts";
import type { Sign } from "../units/angle.ts";
import type { Interval } from "../units/instant.ts";
import type { Bilingual } from "./bilingual.ts";
import type {
  Board,
  BodyId,
  Language,
  Placement,
  SharedView,
  SignNumber,
  SquareView,
  Suggestion,
  WindowView,
} from "./contract.ts";
import { type Finding, letThrough } from "./door.ts";
import { lengthText, readingAt, timeText } from "./local-time.ts";
import { rarityOf } from "./numbers.ts";
import type { BoardChange, SquareReason } from "./phrasebook.ts";
import { phrasesIn } from "./phrases.ts";
import type { SkyFact } from "./sky-facts.ts";

/** A window the engine judged. Those that do not fit stay behind the door (POS-008). */
export interface JudgedWindow extends Interval {
  readonly id: string;
  readonly fits: boolean;
  readonly findings: readonly Finding[];
}

export function goodWindows(
  windows: readonly JudgedWindow[],
  clock: LocalClock,
  language: Language,
): readonly WindowView[] {
  return windows
    .filter(({ fits }) => fits === true)
    .map((window) => windowView(window, clock, language));
}

function windowView(window: JudgedWindow, clock: LocalClock, language: Language): WindowView {
  const phrases = phrasesIn(language);
  const { date, minute, weekday } = readingAt(window.start, clock);
  return {
    id: window.id,
    startUtc: window.start,
    endUtc: window.end,
    start: phrases.clock(minute),
    end: timeText(window.end, date, clock, phrases),
    length: lengthText(window, clock, phrases),
    day: phrases.weekdayAndDate(weekday, phrases.date(date)),
    ...letThrough(window.findings, language),
  };
}

export function squareView(
  sign: SignNumber,
  matches: number,
  reason: SquareReason | undefined,
  language: Language,
): SquareView {
  if (matches > 0 || reason === undefined) return { sign, matches };
  return { sign, matches, why: phrasesIn(language).whyUnavailable(reason) };
}

export function suggestion(
  id: string,
  changes: readonly BoardChange[],
  matches: number,
  board: Board,
  language: Language,
): Suggestion {
  return { id, text: phrasesIn(language).suggestion(changes, matches), matches, board };
}

/** What was read from a question, for `AskView.understood` (ASK-001). */
export function placementText(placement: Placement, language: Language): string {
  const { body, chart, sign, wish } = placement;
  return phrasesIn(language).placement(body, chart, sign, wish);
}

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
    known: person.knownFor.map((work) => work[language]).join(", "),
    shared: input.with === "birth" ? phrases.inBothCharts(facts) : phrases.onBoardAndInChart(facts),
    rarity: phrases.rarity(rarityOf(rarity.have, rarity.known)),
    source: input.source[language],
  };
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
