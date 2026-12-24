import { sign } from "../../units/angle.ts";
import { citation } from "../citation.ts";
import type { BoardChart, BodyId, Language, SignNumber } from "../contract.ts";
import type {
  AskTopic,
  BoardChange,
  LeftOutReason,
  Phrasebook,
  Placed,
  PracticalLimit,
  SquareReason,
  WantedPiece,
} from "../phrasebook.ts";
import { phrasesIn } from "../phrases.ts";
import type { SkyFact } from "../sky-facts.ts";
import {
  CALENDAR_MONTHS,
  CHART_NAMES,
  CONCEPTS,
  DASA_LEVELS,
  KARANAS,
  NAKSHATRAS,
  PAKSHAS,
  PIECES,
  type PieceId,
  SIGNS,
  SOURCE_TITLES,
  TAMIL_MONTHS,
  TITHIS,
  WEEKDAYS,
  YOGAS,
} from "../terms.ts";

// Every text that `src/present` can show, for tests that must see all of them. The types below ask
// for a sample of each phrase and of each kind of fact, so a new one cannot be forgotten.

type Samples<Union extends { kind: string }> = {
  readonly [K in Union["kind"]]: readonly [
    Extract<Union, { kind: K }>,
    ...Extract<Union, { kind: K }>[],
  ];
};

const range = (count: number) => Array.from({ length: count }, (_, i) => i + 1);
const pieces = Object.keys(PIECES) as readonly PieceId[];
const bodies = pieces.filter((piece): piece is BodyId => piece !== "lagnam");
const signs = range(12) as readonly SignNumber[];
const houses = range(12);
const charts: readonly BoardChart[] = ["D1", "D9", "D10"];

type AtLeastOne<T> = readonly [T, ...T[]];
function every<T>(values: readonly T[]): AtLeastOne<T> {
  if (values.length === 0) throw new Error("no samples");
  return values as unknown as AtLeastOne<T>;
}

const FACTS: Samples<SkyFact> = {
  inSign: every(
    pieces.flatMap((piece) =>
      charts.flatMap((chart) =>
        signs.map((sign) => ({ kind: "inSign" as const, piece, chart, sign })),
      ),
    ),
  ),
  inHouse: every(
    bodies.flatMap((body) =>
      (["lagnam", "moon", "sun", "birthMoon"] as const).flatMap((from) =>
        houses.map((house) => ({ kind: "inHouse" as const, body, from, house })),
      ),
    ),
  ),
  together: [
    { kind: "together", bodies: ["sun", "mercury"], chart: "D1", sign: 10 },
    { kind: "together", bodies: ["moon", "mars", "jupiter"], chart: "D9", sign: 4 },
  ],
  vargottama: every(bodies.map((body) => ({ kind: "vargottama", body, sign: 9 }))),
  aspectsBody: every(
    bodies.map((from) => ({
      kind: "aspectsBody" as const,
      from,
      to: from === "moon" ? "venus" : "moon",
    })),
  ),
  aspectsHouse: every(houses.map((house) => ({ kind: "aspectsHouse", from: "jupiter", house }))),
  ownsHouse: [
    { kind: "ownsHouse", body: "sun", houses: [5] },
    { kind: "ownsHouse", body: "venus", houses: [1, 8] },
  ],
  dignity: every(
    bodies.flatMap((body) =>
      (["exalted", "own"] as const).map((dignity) => ({
        kind: "dignity" as const,
        body,
        sign: 4 as const,
        dignity,
      })),
    ),
  ),
  clearOfSun: every(bodies.map((body) => ({ kind: "clearOfSun", body }))),
  starCount: every(range(27).map((count) => ({ kind: "starCount", count }))),
  tamilDate: [{ kind: "tamilDate", month: 9, day: 9 }],
  limb: every([
    ...(
      [
        ["vaaram", 7],
        ["tithi", 30],
        ["nakshatra", 27],
        ["yoga", 27],
        ["karana", 60],
      ] as const
    ).flatMap(([limb, count]) =>
      range(count).map((number) => ({ kind: "limb" as const, value: { limb, number } })),
    ),
  ]),
};

const wednesday = { weekday: 4, date: { month: 9, day: 8 } };
const thursday = { weekday: 5, date: { month: 9, day: 9 } };
const from = { year: 2026, month: 12, day: 24 };
const to = { year: 2028, month: 1, day: 5 };

const LIMITS: Samples<PracticalLimit> = {
  birthTimeWithin: [
    { kind: "birthTimeWithin", minutes: 1 },
    { kind: "birthTimeWithin", minutes: 15 },
  ],
  birthTimeUnknown: [{ kind: "birthTimeUnknown" }],
  placeUnknown: [{ kind: "placeUnknown" }],
  nearSunrise: [
    { kind: "nearSunrise", sunrise: 387, within: 5, days: [wednesday, thursday] },
    { kind: "nearSunrise", sunrise: 387, within: 12, days: [{ weekday: 4 }, { weekday: 5 }] },
  ],
  noSunrise: [{ kind: "noSunrise" }],
  oldZoneRecords: [{ kind: "oldZoneRecords" }],
  monthNearSunset: [
    { kind: "monthNearSunset", month: 10, couldBegin: "earlier" },
    { kind: "monthNearSunset", month: 10, couldBegin: "later" },
  ],
  dateInChennai: [{ kind: "dateInChennai", month: 9, day: 9 }],
  noLagnam: [{ kind: "noLagnam" }],
  noOpeningRule: [{ kind: "noOpeningRule" }],
  noRule: [{ kind: "noRule" }],
  clocksMove: [{ kind: "clocksMove" }],
  d60Lagnam: [{ kind: "d60Lagnam" }],
  dasaDates: [
    { kind: "dasaDates", days: 1 },
    { kind: "dasaDates", days: 6 },
  ],
  datesCovered: [{ kind: "datesCovered", from: 1900, to: 2099 }],
  doctorsRange: [{ kind: "doctorsRange" }],
};

const CHANGES: Samples<BoardChange> = {
  move: every(
    pieces.flatMap((piece) =>
      signs.map((sign) => ({ kind: "move" as const, piece, chart: "D1" as const, to: sign })),
    ),
  ),
  takeOff: every(charts.map((chart) => ({ kind: "takeOff", piece: "saturn", chart }))),
  makePrefer: every(charts.map((chart) => ({ kind: "makePrefer", piece: "moon", chart }))),
  widenDates: [{ kind: "widenDates", from, to }],
  anyHour: [{ kind: "anyHour" }],
};

const REASONS: Samples<SquareReason> = {
  linkedChart: [
    { kind: "linkedChart", charts: ["D1"] },
    { kind: "linkedChart", charts: ["D9", "D10"] },
  ],
  staysNear: every(pieces.map((body) => ({ kind: "staysNear", body, degrees: 28 }))),
  notInRange: [
    { kind: "notInRange", visits: [] },
    { kind: "notInRange", visits: [sign(12)] },
    { kind: "notInRange", visits: [sign(12), sign(1)] },
    { kind: "notInRange", visits: [1, 2, 3, 4, 5].map(sign) },
  ],
  othersNeverMeet: [{ kind: "othersNeverMeet" }],
  neverWith: [
    { kind: "neverWith", pieces: [{ body: "mars", chart: "D1", sign: sign(5) }] },
    {
      kind: "neverWith",
      pieces: [
        { body: "lagnam", chart: "D1", sign: sign(5) },
        { body: "venus", chart: "D9", sign: sign(6) },
      ],
    },
  ],
  neverWithAll: [{ kind: "neverWithAll" }],
};
const SQUARES = pieces.flatMap((body) =>
  charts.map((chart): Placed => ({ body, chart, sign: sign(5) })),
);

const WANTED = pieces.flatMap((piece) =>
  charts.flatMap((chart): readonly WantedPiece[] => [
    { piece, chart, where: { kind: "signs", signs: [4] }, wish: "must", not: false },
    { piece, chart, where: { kind: "signs", signs: [4, 5, 12] }, wish: "prefer", not: false },
    {
      piece,
      chart,
      where: { kind: "houses", houses: [1], from: "lagnam" },
      wish: "must",
      not: true,
    },
    {
      piece,
      chart,
      where: { kind: "houses", houses: [2, 3], from: "moon" },
      wish: "must",
      not: false,
    },
  ]),
);
/** Every key of a record that has to name all of them. */
const keysOf = <K extends string>(all: Readonly<Record<K, true>>) => Object.keys(all) as K[];
const ASK_TOPICS = keysOf<AskTopic>({
  pieces: true,
  dates: true,
  hours: true,
  place: true,
  word: true,
  spelling: true,
});
const LEFT_OUT_REASONS = keysOf<LeftOutReason>({
  unknown: true,
  incomplete: true,
  contradiction: true,
  noSuchDate: true,
  tooManyBoards: true,
  tooManyReadings: true,
  noRoom: true,
  singleMoment: true,
  feastDate: true,
  otherPurpose: true,
  weekday: true,
  timeToSkip: true,
});

const CITATIONS = [
  "274",
  "11.2, first half",
  "11.2, second half",
  "15, first part",
  "15, second part",
  "7.2, note f",
  "33.1-13",
  "page 17",
  "pages 9-14",
];

const allOf = <T extends { kind: string }>(samples: Samples<T>): readonly T[] =>
  Object.values(samples).flat() as T[];

export const EVERY_FACT = allOf<SkyFact>(FACTS);
export const EVERY_LIMIT = allOf<PracticalLimit>(LIMITS);
const everyFact = EVERY_FACT.map((fact) => [fact] as const);

/** Arguments for each phrase. Texts that go into a phrase are made by the phrasebook itself. */
function phraseSamples(book: Phrasebook, language: Language) {
  const time = book.clock(387);
  const later = book.dateAndClock(book.date(to), book.clock(1155));
  const rule = { ta: "கஜகேசரி யோகம்", en: "Gajakesari Yoga" }[language];
  const twoFacts = EVERY_FACT.slice(0, 2).map(book.fact);
  const once = [[]] as const;
  const withTime = [[time]] as const;
  return {
    clock: range(24).map((hour) => [hour * 60 - 1] as const),
    date: range(12).map((month) => [{ ...from, month }] as const),
    dateWithoutYear: [[from]],
    dateAndClock: [[book.date(from), time]],
    weekdayAndDate: range(7).map((weekday) => [weekday, book.date(from)] as const),
    tamilDate: range(12).map((month) => [month, 32] as const),
    at: withTime,
    until: [[time], [later]],
    since: withTime,
    fromTo: [[time, later]],
    allTheTime: [[]],
    length: [[0], [1], [60], [128], [1440], [4560], [2_000_000]],
    nakshatraAndPada: range(27).map((nakshatra) => [nakshatra, 4] as const),
    holds: pieces.flatMap((piece) =>
      (Object.keys(CHART_NAMES) as (keyof typeof CHART_NAMES)[]).map(
        (chart) => [piece, chart, book.fromTo(time, later)] as const,
      ),
    ),
    fact: everyFact,
    reason: [[twoFacts.slice(0, 1)], [twoFacts]],
    everyConditionMet: once,
    source: Object.values(SOURCE_TITLES).flatMap((title) =>
      CITATIONS.map((verse) => [title[language], citation(verse)] as const),
    ),
    inThisChart: [[rule]],
    notInThisChart: [[rule]],
    supportiveOnly: once,
    thisChartHas: once,
    thisChartShows: [[twoFacts]],
    limit: EVERY_LIMIT.map((limit) => [limit] as const),
    repeatedTime: withTime,
    firstOfTwo: withTime,
    secondOfTwo: withTime,
    skippedTime: withTime,
    clockNotYetMoved: withTime,
    clockAlreadyMoved: withTime,
    suggestion: allOf<BoardChange>(CHANGES).flatMap(
      (change) =>
        [
          [[change], 1],
          [[change, change], 1234],
        ] as const,
    ),
    whyUnavailable: SQUARES.flatMap((square) =>
      allOf<SquareReason>(REASONS).map((reason) => [square, reason] as const),
    ),
    placed: pieces.flatMap((piece) => charts.map((chart) => [piece, chart, 4] as const)),
    placement: charts.flatMap(
      (chart) =>
        [
          ["lagnam", chart, 5, "must"],
          ["jupiter", chart, 4, "prefer"],
        ] as const,
    ),
    wanted: WANTED.map((wanted) => [wanted] as const),
    allOf: [[WANTED.slice(0, 2).map(book.wanted)]],
    anyOf: [[WANTED.slice(0, 2).map(book.wanted)]],
    opening: once,
    ownerNakshatra: range(27).map((nakshatra) => [nakshatra] as const),
    everyWeek: once,
    aNakshatra: once,
    askWhich: ASK_TOPICS.map((topic) => [topic] as const),
    leftOut: LEFT_OUT_REASONS.map((reason) => [reason] as const),
    keptAsBefore: [[["place"]], [["pieces", "dates", "to", "place", "hours"]]],
    notAnswered: once,
    notAnsweredHealth: once,
    doctorFirst: once,
    questionTooLong: [[600]],
    nothingUnderstood: once,
    reachOut: once,
    callForSupport: [["14416"]],
    inBothCharts: [[twoFacts.slice(0, 1)], [twoFacts]],
    onBoardAndInChart: [[twoFacts.slice(0, 1)], [twoFacts]],
    rarity: [
      [{ having: 1, among: 1, exact: true }],
      [{ having: 10, among: 10, exact: false }],
      [{ having: 1, among: 100, exact: true }],
      [{ having: 3, among: 10, exact: false }],
      [{ having: 1, among: 1400, exact: false }],
    ],
  } satisfies { readonly [K in keyof Phrasebook]: readonly Readonly<Parameters<Phrasebook[K]>>[] };
}

/** Where a text comes from, and the text. */
export type NamedText = readonly [from: string, text: string];

export function everyTerm(language: Language): readonly NamedText[] {
  const lists = {
    SIGNS: Object.values(SIGNS),
    PIECES: Object.values(PIECES),
    SHORT: [...Object.values(SIGNS), ...Object.values(PIECES)].map(({ short }) => short),
    NAKSHATRAS,
    PAKSHAS: Object.values(PAKSHAS),
    TITHIS,
    YOGAS,
    KARANAS: Object.values(KARANAS),
    WEEKDAYS,
    TAMIL_MONTHS,
    CALENDAR_MONTHS,
    CHART_NAMES: Object.values(CHART_NAMES),
    DASA_LEVELS,
    CONCEPTS: Object.values(CONCEPTS),
    SOURCE_TITLES: Object.values(SOURCE_TITLES),
  };
  return Object.entries(lists).flatMap(([list, terms]) =>
    terms.map((term): NamedText => [list, term[language]]),
  );
}

export function everyPhrase(language: Language): readonly NamedText[] {
  const book = phrasesIn(language);
  return Object.entries(phraseSamples(book, language)).flatMap(([name, samples]) => {
    const write = book[name as keyof Phrasebook] as (...args: readonly unknown[]) => string;
    return samples.map((args): NamedText => [name, write(...args)]);
  });
}
