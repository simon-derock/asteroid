// Everything the interface may know. The interface imports this file and nothing from the engine.
//
// Asteroid shows strengths only (POS-002). There is deliberately no field anywhere in this file
// for a weakness, a warning about fate, or a score. Do not add one.

export type Language = "ta" | "en";

export type BodyId =
  "sun" | "moon" | "mars" | "mercury" | "jupiter" | "venus" | "saturn" | "rahu" | "ketu";

/** Charts that can be searched (VARGA-002). */
export type BoardChart = "D1" | "D9" | "D10";
/** Charts that can be viewed (VARGA-001). */
export type ViewChart =
  | BoardChart
  | "D2"
  | "D3"
  | "D4"
  | "D7"
  | "D12"
  | "D16"
  | "D20"
  | "D24"
  | "D27"
  | "D30"
  | "D40"
  | "D45"
  | "D60";

/** 1 is Mesham and 12 is Meenam. */
export type SignNumber = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12;

/** A strength that is really there (POS-003). */
export interface Highlight {
  readonly id: string;
  readonly title: string;
  /** Why it holds, in one or two plain sentences. */
  readonly reason: string;
  /** Source text and verse. */
  readonly source: string;
}

/** A practical fact in neutral words, such as how exact a birth time is (POS-005). */
export interface PlainFact {
  readonly id: string;
  readonly text: string;
}

export interface PlaceChoice {
  readonly id: string;
  readonly name: string;
  /** Set only when no name is recorded in the chosen language, so `name` is in another one. */
  readonly nameLanguage?: Language;
  /** District, state and country, to tell two places with one name apart. */
  readonly detail: string;
  readonly latitude: number;
  readonly longitude: number;
  readonly zone: string;
}

/** Local clock time as typed, before any time zone is applied. */
export interface LocalTime {
  /** `YYYY-MM-DD` */
  readonly date: string;
  /** `HH:MM` or `HH:MM:SS` */
  readonly time: string;
}

/** Asks the user to choose when a clock change repeated or skipped the time (TIME-002). */
export interface TimeQuestion {
  readonly kind: "timeQuestion";
  readonly text: string;
  readonly choices: readonly { readonly id: string; readonly label: string }[];
}

export interface BirthInput {
  readonly place: PlaceChoice;
  readonly when: LocalTime;
  /** The chosen answer to a `TimeQuestion`. */
  readonly timeChoice?: string;
}

/** One panchangam element with the span it lasts. */
export interface LimbView {
  readonly name: string;
  /** Already written for the reader, such as "until 06:58". */
  readonly span: string;
  readonly startUtc: number;
  readonly endUtc: number;
}

export interface DayView {
  readonly kind: "day";
  readonly calendarDate: string;
  readonly calendarWeekday: string;
  readonly tamilDate: string;
  readonly tamilWeekday: string;
  /** True between midnight and sunrise, when the two weekdays differ (TIME-005). */
  readonly daysDiffer: boolean;
  readonly sunrise: string;
  readonly sunset: string;
  readonly tithi: readonly LimbView[];
  readonly nakshatra: readonly LimbView[];
  readonly yoga: readonly LimbView[];
  readonly karana: readonly LimbView[];
  readonly facts: readonly PlainFact[];
}

export interface PieceView {
  readonly body: BodyId | "lagnam";
  readonly name: string;
  readonly shortName: string;
  readonly sign: SignNumber;
  /** Such as `14°42′`. Empty in divisional charts. */
  readonly degree: string;
  readonly nakshatra: string;
  /** The planet that rules the nakshatra. Empty in divisional charts. */
  readonly starLord: string;
}

export interface ChartView {
  readonly kind: "chart";
  readonly charts: Readonly<Record<ViewChart, readonly PieceView[]>>;
  readonly day: DayView;
  /** How long the Lagnam and other parts hold around this time (CHART-004). */
  readonly holds: readonly PlainFact[];
  readonly highlights: readonly Highlight[];
  readonly dasa: readonly DasaView[];
  readonly facts: readonly PlainFact[];
}

export interface DasaView {
  readonly level: 1 | 2 | 3 | 4;
  readonly lord: string;
  readonly start: string;
  readonly end: string;
  readonly current: boolean;
  readonly parts: readonly DasaView[];
}

export type Wish = "must" | "prefer";

/** One piece the user has put on the board. Rahu stands for the Rahu and Ketu pair (BOARD-004). */
export interface Placement {
  readonly body: Exclude<BodyId, "ketu"> | "lagnam";
  readonly chart: BoardChart;
  readonly sign: SignNumber;
  readonly wish: Wish;
}

export interface Board {
  readonly placements: readonly Placement[];
  /** Local dates, both included. */
  readonly from: string;
  readonly to: string;
  readonly place: PlaceChoice;
  /**
   * Only times inside these hours, such as opening hours. Local `HH:MM`; `to` is not included.
   * When `to` is earlier than `from`, the hours run past midnight. `00:00` as `to` ends the day.
   */
  readonly hours?: { readonly from: string; readonly to: string };
}

export interface SquareView {
  readonly sign: SignNumber;
  /** How many windows remain if the piece goes here. */
  readonly matches: number;
  /** Why the square is unavailable (BOARD-003). Present only when `matches` is 0. */
  readonly why?: string;
}

export interface SquaresView {
  /** The piece cannot change sign within the date range (BOARD-005). */
  readonly locked: boolean;
  readonly squares: Readonly<Record<BoardChart, readonly SquareView[]>>;
}

export interface WindowView {
  readonly id: string;
  readonly startUtc: number;
  readonly endUtc: number;
  readonly start: string;
  readonly end: string;
  readonly length: string;
  /** The local date of the start, `YYYY-MM-DD`. */
  readonly date: string;
  /** The same date, written for the reader. */
  readonly day: string;
  readonly highlights: readonly Highlight[];
  readonly facts: readonly PlainFact[];
}

/** A small change that opens up good times (SOLVE-006). */
export interface Suggestion {
  readonly id: string;
  /** Such as "Move Mars to Simmam: 3 good times". */
  readonly text: string;
  readonly matches: number;
  readonly board: Board;
}

export type SearchEvent =
  | { readonly kind: "window"; readonly window: WindowView }
  | { readonly kind: "progress"; readonly done: number }
  | {
      readonly kind: "finished";
      readonly total: number;
      readonly suggestions: readonly Suggestion[];
      /** What the reader should know about the whole result, also when it is empty (POS-005). */
      readonly facts?: readonly PlainFact[];
    };

/** One thing shared with one well-known person (FAME-001, FAME-005). */
export interface SharedView {
  readonly id: string;
  readonly person: string;
  /** The recorded date of birth, written for the reader. Some records are uncertain. */
  readonly born: string;
  readonly known: string;
  readonly shared: string;
  /** Such as "1 in 100 people in this collection". */
  readonly rarity: string;
  readonly source: string;
}

/** A time that was offered, such as by a hall (MUH-003). Clock times at the place of the board. */
export interface Slot {
  /** `YYYY-MM-DD` */
  readonly date: string;
  /** `HH:MM` */
  readonly from: string;
  /** `HH:MM`, not included. When it is earlier than `from`, the slot ends on the next day. */
  readonly to: string;
}

/** Something that is there for all of a slot or for a part of it. */
export interface SlotPart {
  readonly name: string;
  /** Such as "all the time" or "until 10:12 am". */
  readonly span: string;
}

/** What a slot has. There is no place here for what it lacks, nor for a score or a rank. */
export interface SlotView {
  readonly day: string;
  /** The local date of the start, `YYYY-MM-DD`. */
  readonly date: string;
  readonly start: string;
  readonly end: string;
  readonly length: string;
  /** Two when the Sun rises during the slot. */
  readonly tamilDays: readonly SlotPart[];
  readonly lagnam: readonly SlotPart[];
  readonly nakshatra: readonly SlotPart[];
  readonly tithi: readonly SlotPart[];
  /** The pieces of the board that stand in their square at some time in the slot. */
  readonly pieces: readonly SlotPart[];
  readonly highlights: readonly (Highlight & { readonly span: string })[];
  readonly facts: readonly PlainFact[];
}

export interface CompareView {
  /** In the order in which they were given. */
  readonly slots: readonly SlotView[];
  /** About all of them. */
  readonly facts: readonly PlainFact[];
}

/** What became of a question, for the user to check before anything runs (ASK-001, ASK-004). */
export type AskView = AskBoards | AskMessage;

export interface AskBoards extends AskOpen {
  readonly kind: "boards";
  /**
   * One or more. "Jupiter in the 1st house" with a free Lagnam gives one board per Lagnam sign.
   * They differ only in their placements.
   */
  readonly boards: readonly Board[];
  /** Missing when the question is about neither, such as "in Madurai", and changes only a part. */
  readonly purpose?: "arrangement" | "opening";
  /** The owner's nakshatra for an opening, from 1 to 27, when the question names it. */
  readonly ownerNakshatra?: number;
  /** What is on the board now because of the question, in the language of the app. */
  readonly understood: readonly string[];
  /** Says which parts of the board were not in the question and stayed as they were. */
  readonly kept?: string;
}

/** An answer without a board, so there is nothing to search. */
export interface AskMessage extends AskOpen {
  readonly kind:
    | "empty"
    | "tooLong"
    | "nothingUnderstood"
    /** Something Asteroid does not answer, such as a question about death or illness. */
    | "notAnswered"
    /** A planned birth: the time range set by the doctor comes first (MUH-004). */
    | "doctorFirst"
    /** Someone may be thinking of harming themselves. Shown on its own, before anything else. */
    | "reachOut";
  readonly text: string;
  /** Someone to call now. */
  readonly call?: { readonly text: string; readonly number: string };
}

/** What is still open after a question. */
export interface AskOpen {
  /** The user's own words that did not make it onto the board, with the reason (ASK-004). */
  readonly notUnderstood: readonly { readonly words: readonly string[]; readonly why: string }[];
  readonly questions: readonly AskQuestion[];
}

/** Something that can be read in more than one way. The user chooses; nothing is guessed. */
export interface AskQuestion {
  readonly id: string;
  /** The user's own words that it is about. */
  readonly words: string;
  readonly text: string;
  /** Give the position of the chosen one back in `answers`. */
  readonly options: readonly string[];
}

/** Chosen options by question. They belong to one text. */
export type AskAnswers = Readonly<Record<string, number>>;

/** The engine as the interface sees it. Everything runs off the main thread (SOLVE-009). */
export interface Engine {
  setLanguage(language: Language): Promise<void>;
  findPlaces(text: string): Promise<readonly PlaceChoice[]>;
  day(place: PlaceChoice, date: string): Promise<DayView>;
  chart(birth: BirthInput): Promise<ChartView | TimeQuestion>;
  /** Rejects when another board is asked about before the answer is ready. */
  squares(board: Board, body: Placement["body"]): Promise<SquaresView>;
  /** A time fits when it fits any of the boards. They share one place and one date range. */
  search(boards: readonly Board[], signal: AbortSignal): AsyncIterable<SearchEvent>;
  /** Good times for opening a shop or business (MUH-001). The boards are as in `search`. */
  openingTimes(
    boards: readonly Board[],
    owner: { readonly nakshatra: number },
    signal: AbortSignal,
  ): AsyncIterable<SearchEvent>;
  /**
   * Fixed times side by side, at the place of the board and with its pieces (MUH-003). Give
   * `owner` for an opening, also when the nakshatra is not known: then the rules for openings count.
   */
  compare(
    slots: readonly Slot[],
    board: Board,
    owner?: { readonly nakshatra?: number },
  ): Promise<CompareView>;
  sharedWith(subject: BirthInput | Board): Promise<readonly SharedView[]>;
  /** `current` is the board before the question, also when `answers` are given. */
  ask(text: string, current: Board, answers?: AskAnswers): Promise<AskView>;
}
