// Turns a question in Tamil or English into boards to check before searching (SPEC.md section 14).
// Fixed grammar and word lists only: no model, no network, no clock. What is not understood is
// returned word for word, and what can be read in two ways is returned as a question.

export { type Ask, type AskContext, createAsk, LONGEST_QUESTION } from "./ask.ts";
export { askView } from "./ask-view.ts";
export { MOST_BOARDS, type Together, type Wanted, type Where } from "./boards.ts";
export type { Names, Spellings } from "./names.ts";
export { type FindPlaces, type PlaceMatch, placeFinder } from "./places.ts";
export type {
  Asked,
  AskedBoards,
  Meaning,
  NotUnderstood,
  Question,
  Unclear,
  Understood,
} from "./result.ts";
export type { Beyond, Piece, Refusal } from "./sense.ts";
