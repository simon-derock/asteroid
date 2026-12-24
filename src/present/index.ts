// The only door from the engine to the interface. The interface itself imports `contract.ts` for
// its types and `terms.ts` for names; everything else in this folder is internal.
export { type Bilingual, nth } from "./bilingual.ts";
export { type ChartInput, chartView, dasaViews, type Hold } from "./chart-view.ts";
export { type DayInput, dayView, timeQuestion } from "./day-view.ts";
export {
  type Answer,
  answerAbout,
  type Finding,
  type LimitFinding,
  letThrough,
  plainFact,
  type RuleFinding,
  type Shown,
} from "./door.ts";
export { type SharedFeature, type SharedInput, sharedView } from "./people-view.ts";
export type {
  AskTopic,
  BoardChange,
  BoardPart,
  CalendarDate,
  LeftOutReason,
  PracticalLimit,
  SquareReason,
  TamilDayName,
  WantedPiece,
} from "./phrasebook.ts";
export { phrasesIn } from "./phrases.ts";
export { areaOf, placeText } from "./place-text.ts";
export type { JudgedCondition } from "./reasons.ts";
export { strayWords } from "./script.ts";
export {
  type BoardMiss,
  goodWindows,
  type JudgedSquares,
  type JudgedWindow,
  placementText,
  squaresView,
  suggestions,
} from "./search-view.ts";
export type { HouseOrigin, LimbName, SkyFact } from "./sky-facts.ts";
export { type JudgedSlot, type Lasting, slotView } from "./slot-view.ts";
export { type AcceptedNames, acceptedNames } from "./spellings.ts";
export { type PieceId, type Terms, termsIn } from "./terms.ts";
export { type TextProblem, textProblems } from "./text-check.ts";
export { ALLOWED_TEXTS, type AllowedText } from "./word-list.ts";
