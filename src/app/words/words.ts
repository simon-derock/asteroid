/** Purposes a date can be looked for. */
export type PurposeName = "any" | "opening";
export type ThemeChoice = "auto" | "light" | "dark";

/**
 * Every word of the interface itself, in one language. A word missing from a language file does
 * not compile (L10N-002). Astrological terms are not here: they come from `Terms`.
 */
export interface Words {
  readonly appName: string;
  /** The name of the other language, in that language. */
  readonly otherLanguage: string;
  readonly skipToContent: string;
  readonly preview: string;
  readonly newRelease: string;
  readonly reload: string;
  readonly tryAgain: string;
  readonly notLoaded: string;
  readonly loading: string;
  readonly close: string;
  readonly back: string;

  readonly nav: {
    readonly label: string;
    readonly board: string;
    readonly day: string;
    readonly birth: string;
    readonly about: string;
  };
  readonly theme: { readonly label: string } & Readonly<Record<ThemeChoice, string>>;

  readonly months: readonly string[];
  /** Sunday first. */
  readonly weekdays: readonly string[];
  readonly date: (weekday: string, day: number, month: string, year: number) => string;
  readonly shortDate: (day: number, month: string, year: number) => string;
  /** Hour of the day from 0 to 23, for people who read a 12-hour clock. */
  readonly hour: (hour: number) => string;
  /** A clock time such as `09:05`, the way the engine writes it in this language. */
  readonly clock: (time: string) => string;

  readonly field: {
    readonly day: string;
    readonly month: string;
    readonly year: string;
    readonly hour: string;
    readonly minute: string;
    readonly place: string;
    readonly placeHint: string;
    readonly noPlace: string;
    readonly placesFound: (count: number) => string;
    readonly checkDate: string;
    readonly checkMinute: string;
  };

  readonly board: {
    readonly title: string;
    readonly charts: string;
    /** In a list of charts, where many readers of English look for the number. */
    readonly chartOption: (name: string, code: string) => string;
    readonly chart: (name: string) => string;
    readonly tray: string;
    /** In the middle of an empty board, where the date will be. */
    readonly courtyard: string;
    readonly start: string;
    readonly showMe: (piece: string) => string;
    readonly held: string;
    readonly pickedUp: (piece: string, squares: number) => string;
    readonly heldLocked: (piece: string, sign: string) => string;
    readonly placed: (piece: string, sign: string, chart: string) => string;
    readonly putBack: string;
    readonly freed: (piece: string) => string;
    readonly counting: string;
    readonly unavailable: string;
    readonly whyUnavailable: (piece: string, sign: string) => string;
    readonly wish: (piece: string) => string;
    readonly must: string;
    readonly prefer: string;
    readonly free: string;
    readonly wishHint: string;
    readonly clear: string;
    readonly cleared: string;
    readonly pair: (first: string, second: string) => string;
    readonly pieceFree: (piece: string) => string;
    readonly pieceOn: (piece: string, places: string) => string;
    readonly pieceLocked: (piece: string, sign: string) => string;
    readonly squareFree: (sign: string, count: number) => string;
    readonly squareClosed: (sign: string) => string;
    readonly squareEmpty: (sign: string) => string;
    readonly squareWith: (sign: string, pieces: string) => string;
    readonly inSign: (chart: string, sign: string) => string;
    readonly keys: string;
    readonly finer: Readonly<Record<"D9" | "D10", string>>;
    readonly chooseOne: string;
    /** Several arrangements at once, such as one for each sign of the Lagnam. */
    readonly anyOf: (index: number, count: number) => string;
    readonly onlyThis: string;
    readonly previousBoard: string;
    readonly nextBoard: string;
  };

  readonly search: {
    readonly label: string;
    readonly dates: string;
    readonly from: string;
    readonly to: string;
    readonly order: string;
    readonly span: { readonly quarter: string; readonly year: string; readonly decade: string };
    readonly ownDates: string;
    readonly hours: string;
    readonly anyHour: string;
    readonly onlyHours: string;
    readonly hoursText: (from: string, to: string) => string;
    readonly hoursFrom: string;
    readonly hoursTo: string;
    readonly purpose: string;
    readonly purposes: Readonly<Record<PurposeName, string>>;
    readonly ownerStar: string;
    readonly done: string;
  };

  readonly results: {
    readonly title: string;
    readonly waiting: string;
    /** Pieces from a question are on the board, and nothing has been searched yet. */
    readonly ready: string;
    readonly starFirst: string;
    readonly searching: string;
    readonly count: (count: number) => string;
    readonly position: (index: number, count: number) => string;
    readonly previous: string;
    readonly next: string;
    readonly seeAll: string;
    readonly more: string;
    readonly between: (start: string, end: string) => string;
    readonly lasts: (length: string) => string;
    readonly why: string;
    readonly source: (source: string) => string;
    readonly showOnBoard: string;
    readonly shownOnBoard: string;
    readonly openDay: string;
    readonly suggestions: string;
    readonly suggestionsHint: string;
    readonly widen: string;
  };

  readonly ask: {
    readonly label: string;
    readonly hint: string;
    readonly example: string;
    readonly go: string;
    readonly understood: string;
    readonly notUnderstood: string;
    readonly check: string;
    readonly confirm: string;
    readonly undo: string;
    readonly chooseStar: string;
  };

  /** Fixed times that the user was given (MUH-003). */
  readonly compare: {
    readonly link: string;
    readonly back: string;
    readonly title: string;
    readonly intro: string;
    readonly slot: (number: number) => string;
    readonly date: string;
    readonly nextDay: string;
    readonly add: string;
    readonly remove: string;
    readonly removeSlot: (number: number) => string;
    readonly show: string;
    readonly needAll: string;
    readonly needLength: string;
    readonly result: string;
    readonly pieces: string;
    readonly highlights: string;
  };

  readonly share: {
    readonly button: string;
    readonly hint: string;
    readonly copied: string;
    readonly copyThis: string;
    readonly unreadable: string;
  };

  readonly people: {
    readonly title: string;
    readonly boardTitle: string;
    readonly next: string;
    readonly position: (index: number, count: number) => string;
    /** `date` is written by the engine. */
    readonly born: (date: string) => string;
  };

  readonly day: {
    readonly title: string;
    readonly today: string;
    readonly previous: string;
    readonly next: string;
    readonly otherDay: string;
    readonly date: string;
    readonly calendarDay: string;
    readonly tamilDay: string;
    readonly sunrise: string;
    readonly sunset: string;
    readonly beginsAt: (sunrise: string) => string;
    readonly stillBefore: (tamil: string, calendar: string) => string;
    readonly limbs: Readonly<Record<"tithi" | "nakshatra" | "yoga" | "karana", string>>;
    readonly now: string;
    readonly facts: string;
  };

  readonly birth: {
    readonly title: string;
    readonly intro: string;
    readonly name: string;
    readonly nameHint: string;
    readonly date: string;
    readonly time: string;
    readonly place: string;
    readonly show: string;
    readonly needDate: string;
    readonly needTime: string;
    readonly needPlace: string;
    readonly change: string;
    readonly question: string;
    readonly charts: string;
    readonly highlights: string;
    readonly holds: string;
    readonly starLord: string;
    readonly house: string;
    readonly houses: string;
    /** The lord of a house, with the house it stands in. */
    readonly lord: string;
    readonly standing: string;
    readonly seenBy: string;
    readonly points: string;
    readonly meetings: string;
    readonly starts: string;
    readonly ends: string;
    /** The parts of one period, such as the bukthis of the Rahu dasa. */
    readonly partsOf: (lord: string, level: string, parts: string) => string;
    readonly dasa: string;
    readonly dasaLevels: readonly [string, string, string, string];
    readonly until: (end: string) => string;
    readonly pieces: string;
    readonly piece: string;
    readonly sign: string;
    readonly degree: string;
    readonly star: string;
    readonly save: string;
    readonly saved: string;
    readonly notSaved: string;
    readonly unnamed: string;
    readonly savedTitle: string;
    readonly savedHint: string;
    readonly open: (name: string) => string;
    readonly remove: string;
    readonly removeNamed: (name: string) => string;
    readonly removeAll: string;
    readonly removedAll: string;
  };

  readonly about: {
    readonly title: string;
    readonly lead: string;
    readonly strengthsTitle: string;
    readonly strengths: string;
    readonly privacyTitle: string;
    readonly privacy: readonly string[];
    readonly howTitle: string;
    readonly how: readonly string[];
    readonly creditsTitle: string;
    readonly credits: readonly {
      readonly name: string;
      readonly use: string;
      readonly licence: string;
      readonly url: string;
      readonly licenceUrl: string;
    }[];
    readonly codeTitle: string;
    readonly code: string;
  };
}
