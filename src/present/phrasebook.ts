import type { Sign } from "../units/angle.ts";
import type { Citation } from "./citation.ts";
import type { BoardChart, SignNumber, ViewChart, Wish } from "./contract.ts";
import type { SkyFact } from "./sky-facts.ts";
import type { PieceId } from "./terms.ts";

// Every sentence with something variable in it. `english.ts` and `tamil.ts` each write all of them
// in full, so a sentence missing in one language does not compile (L10N-002), and neither language
// has to follow the word order of the other.

export interface CalendarDate {
  readonly year: number;
  readonly month: number;
  readonly day: number;
}

/** A Tamil day by weekday (1 is Sunday) and, where one can be counted, Tamil date. */
export interface TamilDayName {
  readonly weekday: number;
  readonly date?: { readonly month: number; readonly day: number };
}

/** A practical limit that is always shown, in neutral words (POS-005). */
export type PracticalLimit =
  | { readonly kind: "birthTimeWithin"; readonly minutes: number }
  | { readonly kind: "birthTimeUnknown" }
  | { readonly kind: "placeUnknown" }
  /** TIME-006. `sunrise` counts minutes from midnight, `within` is how close counts as close. */
  | {
      readonly kind: "nearSunrise";
      readonly sunrise: number;
      readonly within: number;
      readonly days: readonly [TamilDayName, TamilDayName];
    }
  /** `tamilDay.v1`. */
  | { readonly kind: "noSunrise" }
  /** TIME-007. */
  | { readonly kind: "oldZoneRecords" }
  /** PAN-008. */
  | {
      readonly kind: "monthNearSunset";
      readonly month: number;
      readonly couldBegin: "earlier" | "later";
    }
  /** PAN-011. */
  | { readonly kind: "dateInChennai"; readonly month: number; readonly day: number }
  | { readonly kind: "noLagnam" }
  /** RULE-005. Every rule for openings is still a draft. */
  | { readonly kind: "noOpeningRule" }
  /** VARGA-003. */
  | { readonly kind: "d60Lagnam" }
  /** CHART-005. How far one minute of birth time can move the dates. */
  | { readonly kind: "dasaDates"; readonly days: number }
  | { readonly kind: "datesCovered"; readonly from: number; readonly to: number }
  /** MUH-004. */
  | { readonly kind: "doctorsRange" };

/** A piece in a square. */
export interface Placed {
  readonly body: PieceId;
  readonly chart: BoardChart;
  readonly sign: Sign;
}

/**
 * Why a piece cannot go to a square with the current pieces and dates (BOARD-003). `Blocked` of
 * `src/solver` fits.
 */
export type SquareReason =
  /** Where the piece stands in these charts leaves other squares for it in this one. */
  | { readonly kind: "linkedChart"; readonly charts: readonly BoardChart[] }
  /** The two are never further apart than this. */
  | { readonly kind: "staysNear"; readonly body: PieceId; readonly degrees: number }
  /** `visits` are the signs it does reach. */
  | { readonly kind: "notInRange"; readonly visits: readonly Sign[] }
  /** The other pieces have no match among themselves, wherever this one goes. */
  | { readonly kind: "othersNeverMeet" }
  /** Each of these alone never meets this square. */
  | { readonly kind: "neverWith"; readonly pieces: readonly Placed[] }
  /** Each other piece meets this square at some time, but never all at once. */
  | { readonly kind: "neverWithAll" };

/** A small change to a board that opens up times (SOLVE-006). */
export type BoardChange =
  | {
      readonly kind: "move";
      readonly piece: PieceId;
      readonly chart: BoardChart;
      readonly to: SignNumber;
    }
  | { readonly kind: "takeOff"; readonly piece: PieceId; readonly chart: BoardChart }
  | { readonly kind: "makePrefer"; readonly piece: PieceId; readonly chart: BoardChart }
  | { readonly kind: "widenDates"; readonly from: CalendarDate; readonly to: CalendarDate }
  | { readonly kind: "anyHour" };

/** `having` of every `among` people, rounded unless `exact`. */
export interface Rarity {
  readonly having: number;
  readonly among: number;
  readonly exact: boolean;
}

export interface Phrasebook {
  // Time. `minute` counts from midnight, 0 to 1439. Times that go into other phrases are texts
  // made by `clock`, `date` or `dateAndClock`.
  clock(minute: number): string;
  date(date: CalendarDate): string;
  dateWithoutYear(date: CalendarDate): string;
  dateAndClock(date: string, clock: string): string;
  weekdayAndDate(weekday: number, date: string): string;
  tamilDate(month: number, day: number): string;
  at(time: string): string;
  until(end: string): string;
  since(start: string): string;
  fromTo(start: string, end: string): string;
  length(minutes: number): string;

  // Charts
  nakshatraAndPada(nakshatra: number, pada: number): string;
  /** CHART-004. `span` is made by `fromTo`, `until` or `since`. */
  holds(piece: PieceId, chart: ViewChart, span: string): string;

  // Strengths
  fact(fact: SkyFact): string;
  /** Joins facts into one sentence. */
  reason(facts: readonly string[]): string;
  everyConditionMet(): string;
  source(title: string, citation: Citation): string;
  inThisChart(name: string): string;
  notInThisChart(name: string): string;
  supportiveOnly(): string;
  thisChartHas(): string;
  thisChartShows(facts: readonly string[]): string;

  limit(limit: PracticalLimit): string;

  // Clock changes (TIME-002)
  repeatedTime(clock: string): string;
  firstOfTwo(clock: string): string;
  secondOfTwo(clock: string): string;
  skippedTime(clock: string): string;
  clockNotYetMoved(clock: string): string;
  clockAlreadyMoved(clock: string): string;

  // Board and search
  /** All the changes are made together. */
  suggestion(changes: readonly BoardChange[], count: number): string;
  whyUnavailable(square: Placed, reason: SquareReason): string;
  placement(piece: PieceId, chart: BoardChart, sign: SignNumber, wish: Wish): string;

  // Well-known people
  inBothCharts(facts: readonly string[]): string;
  onBoardAndInChart(facts: readonly string[]): string;
  rarity(rarity: Rarity): string;
}
