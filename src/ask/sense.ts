import type { BoardChart, BodyId, SignNumber, Wish } from "../present/contract.ts";
import type { PlaceMatch } from "./places.ts";

/** What a board can hold a sign for. Ketu is asked for by name and becomes Rahu on the board. */
export type Piece = BodyId | "lagnam";

/** 1 to 12, counted from the reference sign. */
export type HouseNumber = SignNumber;

export type Refusal =
  /** The question is about something Asteroid does not answer, in any release. */
  "death" | "lifespan" | "illness" | "babySex" | "selfHarm";

/** Things that are understood but have no place on a board. */
export type Beyond =
  | "aspect"
  | "chart"
  | "dasa"
  | "degree"
  | "dignity"
  | "festivalDate"
  | "limb"
  | "motion"
  | "nakshatra"
  | "purpose"
  | "timeOfDayPoint"
  | "timeToAvoid"
  | "weekday"
  | "yoga";

export type Unit = "day" | "week" | "month" | "year";

/** Which side of the word it belongs to stands on: "before March", but மார்ச்சுக்கு முன். */
export type Side = "pre" | "post";

/** One meaning of one word. A word may have several. */
export type Sense =
  | { readonly is: "piece"; readonly piece: Piece }
  | { readonly is: "sign"; readonly sign: SignNumber }
  | { readonly is: "houses"; readonly houses: readonly HouseNumber[] }
  | { readonly is: "houseWord" }
  | { readonly is: "signWord" }
  | { readonly is: "chart"; readonly chart: BoardChart }
  /** `clock24` marks 09 and 13, which can only be hours of a 24-hour clock. */
  | {
      readonly is: "number";
      readonly value: number;
      readonly clock24?: true;
      readonly ordinal?: true;
    }
  | {
      readonly is: "clock";
      readonly hour: number;
      readonly minute: number;
      readonly clock24?: true;
    }
  | { readonly is: "writtenDate"; readonly parts: readonly number[]; readonly yearFirst: boolean }
  /** A country with one time zone, which tells places with one name apart. */
  | { readonly is: "region"; readonly zone: string }
  | {
      readonly is: "places";
      readonly matches: readonly PlaceMatch[];
      /** Stands after "in" or has a case ending, so it is a place for sure. */
      readonly named: boolean;
    }
  | { readonly is: "month"; readonly month: number }
  | { readonly is: "tamilMonth"; readonly month: number }
  | { readonly is: "nakshatra"; readonly nakshatra: number }
  | { readonly is: "nakshatraWord" }
  /** 1 is Sunday. */
  | { readonly is: "weekday"; readonly weekday: number; readonly every?: true }
  | { readonly is: "feast"; readonly tamil: boolean; readonly month: number; readonly day: number }
  | { readonly is: "unit"; readonly unit: Unit }
  | { readonly is: "which"; readonly step: -1 | 0 | 1; readonly coming?: true }
  | { readonly is: "dayFromToday"; readonly days: number }
  | { readonly is: "dateWord" }
  /** "Early March", ஐப்பசி கடைசில. Known, so that it is shown as left out, never overheard. */
  | { readonly is: "partOfTime" }
  | { readonly is: "dayPart"; readonly part: DayPart }
  | { readonly is: "meridiem"; readonly half: "am" | "pm" }
  | { readonly is: "fixedTime"; readonly hour: number }
  | { readonly is: "clockWord" }
  | { readonly is: "link"; readonly link: Link; readonly side: Side }
  | { readonly is: "wish"; readonly wish: Wish; readonly side: Side }
  | { readonly is: "not"; readonly side: Side }
  | { readonly is: "each" }
  | { readonly is: "inOrder" }
  | { readonly is: "together" }
  | { readonly is: "opposite" }
  | { readonly is: "venture" }
  | { readonly is: "begin" }
  | { readonly is: "opening" }
  | { readonly is: "beyond"; readonly what: Beyond }
  | { readonly is: "refused"; readonly why: Refusal }
  | { readonly is: "caesarean" }
  | { readonly is: "sex"; readonly sex: "male" | "female" | "either" }
  | { readonly is: "child" }
  /** Being born. Together with a child it is a planned birth, which waits for the doctor. */
  | { readonly is: "birth" }
  | { readonly is: "mark"; readonly mark: "comma" | "stop" | "dash" }
  /** Changes nothing: "the", "please", எனக்கு. */
  | { readonly is: "filler" };

export type DayPart = "earlyMorning" | "morning" | "afternoon" | "evening" | "night" | "day";

export type Link =
  | "in"
  | "from"
  | "to"
  | "until"
  | "before"
  | "after"
  | "within"
  | "between"
  | "with"
  | "and"
  | "or";
