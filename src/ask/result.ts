import type { Board, PlaceChoice } from "../present/contract.ts";
import type { AskTopic, BoardPart } from "../present/index.ts";
import type { Together } from "./boards.ts";
import type { Beyond, Refusal } from "./sense.ts";
import type { Span } from "./text.ts";

// What a question became. There is no text for the user here, only codes, meanings and the
// user's own words, so the interface can say it in either language.

export type Asked =
  /** Nothing was typed. */
  | { readonly kind: "empty" }
  /** Longer than a question. `limit` is in UTF-16 units. */
  | { readonly kind: "tooLong"; readonly limit: number }
  /** Not something Asteroid answers. No board, so nothing can be searched. */
  | { readonly kind: "notAnswered"; readonly why: Refusal }
  /** A caesarean: the time range set by the doctor comes first (MUH-004). No board. */
  | { readonly kind: "doctorFirst" }
  /** No word of it says anything about a board. */
  | ({ readonly kind: "nothingUnderstood" } & Unclear)
  | AskedBoards;

export interface AskedBoards extends Unclear {
  readonly kind: "boards";
  /**
   * `opening` is a search for good times to open a shop or business (MUH-001). Missing when the
   * question names neither pieces nor an opening, such as "in Madurai".
   */
  readonly purpose?: "arrangement" | "opening";
  /** The owner's star, 1 to 27, when the question names it. */
  readonly ownerNakshatra?: number;
  /**
   * At least one. "Jupiter in the 1st house" with a free Lagnam gives one board for each Lagnam
   * sign. A time fits when it fits any of them. They differ only in their placements.
   */
  readonly boards: readonly [Board, ...Board[]];
  readonly understood: readonly Understood[];
  /**
   * Parts of the boards that the question did not say. They are still as they were. `to` alone
   * means that the range has a start but no end: "after Pongal".
   */
  readonly kept: readonly BoardPart[];
}

export interface Unclear {
  /** Every word that did not make it onto the board, exactly as typed (ASK-004). */
  readonly notUnderstood: readonly NotUnderstood[];
  /** What the user has to choose. The boards leave that part out until then. */
  readonly questions: readonly Question[];
  /**
   * Words that change nothing, such as "please" and எனக்கு. With the words above and those in
   * `understood` this is the whole question, so no word can get lost.
   */
  readonly passedOver: readonly string[];
}

export interface Understood {
  /** The user's own words. "…" stands for words between them that belong to something else. */
  readonly text: string;
  readonly meaning: Meaning;
}

export type Meaning =
  /** Usually one list of wishes. More than one when the question says "or". */
  | { readonly kind: "pieces"; readonly either: readonly Together[] }
  /** Local dates, both included. `to` is missing in "after Pongal". */
  | { readonly kind: "dates"; readonly from: string; readonly to?: string }
  /** Local `HH:MM`, as in `Board.hours`. */
  | { readonly kind: "hours"; readonly from: string; readonly to: string }
  | { readonly kind: "place"; readonly place: PlaceChoice }
  | { readonly kind: "opening" }
  | { readonly kind: "ownerNakshatra"; readonly nakshatra: number }
  /** Clear, but a board has no room for it. */
  | { readonly kind: "beyond"; readonly what: Beyond }
  /** A word from the lists that may have been meant. English is in small letters. */
  | { readonly kind: "word"; readonly word: string };

export interface NotUnderstood extends Span {
  readonly why:
    | "unknown"
    /** Known, but the rest is missing: a planet without a place. */
    | "incomplete"
    /** Known, but a board has no room for it. `what` says which kind of thing it is. */
    | "boardCannotHold"
    /** Cannot be true together with what was said before. */
    | "contradiction"
    | "noSuchDate"
    | "tooManyBoards"
    /** So many planets and places in one sentence that nobody could choose between the readings. */
    | "tooManyReadings";
  readonly what?: Beyond;
}

export interface Question extends Span {
  /** Stays the same while the text does. Give it back in `answers` with the number of an option. */
  readonly id: string;
  readonly about: AskTopic;
  /** Two or more, except that a spelling or a place may have one: "did you mean this?". */
  readonly options: readonly Meaning[];
}
