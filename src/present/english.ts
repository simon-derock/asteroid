import { nth } from "./bilingual.ts";
import type { CitedPart } from "./citation.ts";
import type { BoardChart, ViewChart, Wish } from "./contract.ts";
import { limbTerm } from "./limb-terms.ts";
import { grouped, lengthParts } from "./numbers.ts";
import type {
  AskTopic,
  BoardChange,
  BoardPart,
  LeftOutReason,
  Phrasebook,
  Placed,
  PracticalLimit,
  SquareReason,
  TamilDayName,
  WantedPiece,
} from "./phrasebook.ts";
import type { HouseOrigin, LimbName, SkyFact } from "./sky-facts.ts";
import {
  CALENDAR_MONTHS,
  nakshatraTerm,
  PIECES,
  type PieceId,
  signTerm,
  tamilMonthTerm,
  weekdayTerm,
} from "./terms.ts";

const CITED_PARTS: Readonly<Record<CitedPart, string>> = {
  firstHalf: "first half",
  secondHalf: "second half",
  firstPart: "first part",
  secondPart: "second part",
  note: "note",
};

const WISHES: Readonly<Record<Wish, string>> = { must: "must", prefer: "prefer" };

const month = (number: number): string => nth(CALENDAR_MONTHS, number, "month").en;
const two = (value: number): string => String(value).padStart(2, "0");
const signName = (sign: number): string => signTerm(sign).en;
const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);
const inChart = (chart: BoardChart): string => (chart === "D1" ? "" : ` in ${chart}`);

function counted(count: number, one: string): string {
  return `${grouped(count)} ${one}${count === 1 ? "" : "s"}`;
}

/** As it stands inside a sentence: "the Moon", but "Mars". */
function piece(id: PieceId): string {
  const name = PIECES[id].en;
  return id === "sun" || id === "moon" || id === "lagnam" ? `the ${name}` : name;
}

function list(items: readonly string[], last = "and"): string {
  if (items.length < 3) return items.join(` ${last} `);
  return `${items.slice(0, -1).join(", ")}, ${last} ${items.at(-1)}`;
}

/** Up to 27, the highest number counted here. */
function ordinal(value: number): string {
  const last = value > 20 ? value % 10 : value;
  return `${value}${["st", "nd", "rd"][last - 1] ?? "th"}`;
}

function clock(minute: number): string {
  const hour = Math.floor(minute / 60);
  return `${hour % 12 || 12}:${two(minute % 60)} ${hour < 12 ? "am" : "pm"}`;
}

const date: Phrasebook["date"] = ({ year, month: number, day }) =>
  `${day} ${month(number)} ${year}`;

const tamilDate: Phrasebook["tamilDate"] = (number, day) => `${tamilMonthTerm(number).en} ${day}`;

function tamilDay({ weekday, date: counted }: TamilDayName): string {
  const name = weekdayTerm(weekday).en;
  return counted === undefined ? name : `${name}, ${tamilDate(counted.month, counted.day)}`;
}

function houseFrom(house: number, from: HouseOrigin): string {
  if (from === "birthMoon") {
    return house === 1 ? "in the birth sign" : `in the ${ordinal(house)} house from the birth sign`;
  }
  return `in the ${ordinal(house)} house${from === "lagnam" ? "" : ` from ${piece(from)}`}`;
}

function limb(value: LimbName): string {
  switch (value.limb) {
    case "vaaram":
      return `the day is ${weekdayTerm(value.number).en}`;
    case "tithi":
      return `the tithi is ${limbTerm("tithi", value.number).en}`;
    case "nakshatra":
      return `the Moon is in ${limbTerm("nakshatra", value.number).en}`;
    case "yoga":
      return `the yoga is ${limbTerm("yoga", value.number).en}`;
    case "karana":
      return `the karana is ${limbTerm("karana", value.number).en}`;
  }
}

function fact(value: SkyFact): string {
  switch (value.kind) {
    case "inSign":
      return `${piece(value.piece)} is in ${signName(value.sign)}${inChart(value.chart)}`;
    case "inHouse":
      return value.house === 1 && (value.from === "moon" || value.from === "sun")
        ? `${piece(value.body)} is with ${piece(value.from)}`
        : `${piece(value.body)} is ${houseFrom(value.house, value.from)}`;
    case "together":
      return `${list(value.bodies.map(piece))} are together in ${signName(value.sign)}${inChart(value.chart)}`;
    case "vargottama":
      return `${piece(value.body)} is in ${signName(value.sign)} in both D1 and D9 (Vargottama)`;
    case "aspectsBody":
      return `${piece(value.from)} aspects ${piece(value.to)}`;
    case "aspectsHouse":
      return `${piece(value.from)} aspects the ${ordinal(value.house)} house`;
    case "ownsHouse": {
      const houses = `${list(value.houses.map(ordinal))} house${value.houses.length === 1 ? "" : "s"}`;
      return `${piece(value.body)} rules the ${houses}`;
    }
    case "dignity": {
      const sign = signName(value.sign);
      const how = value.dignity === "exalted" ? `exalted in ${sign}` : `in its own sign, ${sign}`;
      return `${piece(value.body)} is ${how}`;
    }
    case "clearOfSun":
      return `${piece(value.body)} stands well apart from the Sun`;
    case "limb":
      return limb(value.value);
    case "starCount":
      return value.count === 1
        ? "the Moon is in the owner's own nakshatra"
        : `the Moon is in the ${ordinal(value.count)} nakshatra counted from the owner's`;
    case "tamilDate":
      return `the Tamil date is ${tamilDate(value.month, value.day)}`;
  }
}

function limit(value: PracticalLimit): string {
  switch (value.kind) {
    case "birthTimeWithin":
      return `The birth time is known to within about ${counted(value.minutes, "minute")}.`;
    case "birthTimeUnknown":
      return "The birth time is not known, so only what stays the same all day is shown.";
    case "placeUnknown":
      return "No place is chosen yet, so sunrise and the Lagnam are left out.";
    case "nearSunrise":
      return `This time is within ${value.within} minutes of sunrise (${clock(value.sunrise)}), so both possible Tamil days are shown: ${value.days.map(tamilDay).join(" or ")}.`;
    case "noSunrise":
      return "The Sun does not rise here on this date, so there is no Tamil day to show.";
    case "oldZoneRecords":
      return "For dates before 1970, clock records are certain only for the main city of each time zone.";
    case "monthNearSunset":
      return `The Sun enters the new sign within a minute of sunset, so ${tamilMonthTerm(value.month).en} could also begin a day ${value.couldBegin}.`;
    case "dateInChennai":
      return `In Chennai the Tamil date is ${tamilDate(value.month, value.day)}.`;
    case "noLagnam":
      return "The Lagnam is not shown for places this far north or south.";
    case "noOpeningRule":
      return "No astrologer has approved a rule for openings yet, so none is used here.";
    case "noRule":
      return "No astrologer has approved a rule yet, so only the facts are shown.";
    case "clocksMove":
      return "Clocks are moved on this date. A time that comes twice is taken the first time, and a skipped one from the moment the clocks move.";
    case "d60Lagnam":
      return "The D60 Lagnam changes about every 2 minutes.";
    case "dasaDates":
      return `One minute of birth time can move these dates by up to ${counted(value.days, "day")}.`;
    case "datesCovered":
      return `Dates from ${value.from} to ${value.to} are covered.`;
    case "doctorsRange":
      return "Only times inside the range set by the doctor are shown. The doctor's decision comes first.";
  }
}

function change(value: BoardChange): string {
  switch (value.kind) {
    case "move":
      return `move ${piece(value.piece)} to ${signName(value.to)}${inChart(value.chart)}`;
    case "takeOff":
      return `take ${piece(value.piece)} off the board${inChart(value.chart)}`;
    case "makePrefer":
      return `set ${piece(value.piece)}${inChart(value.chart)} to ${WISHES.prefer}`;
    case "widenDates":
      return `look from ${date(value.from)} to ${date(value.to)}`;
    case "anyHour":
      return "look at any hour of the day";
  }
}

/** A list of more signs than this would say less than one short sentence. */
const MOST_VISITS = 4;

function whyUnavailable({ body, chart, sign }: Placed, reason: SquareReason): string {
  switch (reason.kind) {
    case "linkedChart":
      return `With ${piece(body)} where it is in ${list(reason.charts)}, other squares fit in ${chart}.`;
    case "staysNear":
      return `${capital(piece(body))} is never more than about ${reason.degrees}° from ${piece(reason.body)}.`;
    case "notInRange":
      return reason.visits.length > MOST_VISITS || reason.visits.length === 0
        ? `${capital(piece(body))} does not come to ${signName(sign)}${inChart(chart)} on these dates.`
        : `On these dates ${piece(body)} is in ${list(reason.visits.map(signName), "or")}${inChart(chart)}.`;
    case "othersNeverMeet":
      return "On these dates the other pieces do not come together, wherever this one goes.";
    case "neverWith": {
      const others = reason.pieces.map(
        (one) => `${piece(one.body)} in ${signName(one.sign)}${inChart(one.chart)}`,
      );
      return `On these dates this square does not come together with ${list(others, "or")}.`;
    }
    case "neverWithAll":
      return "On these dates this square meets each of the other pieces, but not all at once.";
  }
}

function wanted({ piece: id, chart, where, wish, not }: WantedPiece): string {
  const place =
    where.kind === "signs"
      ? list(where.signs.map(signName), "or")
      : `the ${list(where.houses.map(ordinal), "or")} house${where.from === "lagnam" ? "" : ` from ${piece(where.from)}`}`;
  const preferred = wish === "prefer" ? ` (${WISHES.prefer})` : "";
  return `${PIECES[id].en} ${not ? "not " : ""}in ${place}${inChart(chart)}${preferred}`;
}

const ASK_WHICH: Readonly<Record<AskTopic, string>> = {
  pieces: "Which arrangement do you mean?",
  dates: "Which dates do you mean?",
  hours: "Which hours do you mean?",
  place: "Which place do you mean?",
  word: "What does this stand for?",
  spelling: "Did you mean this?",
};

const LEFT_OUT: Readonly<Record<LeftOutReason, string>> = {
  unknown: "Not a word the board knows",
  incomplete: "Something is missing beside it",
  contradiction: "Does not fit together with the rest",
  noSuchDate: "Not a date from 1900 to 2099",
  tooManyBoards: "Leaves very many arrangements. Naming the Lagnam narrows it down",
  tooManyReadings: "Can be read in many ways. One sentence at a time works best",
  noRoom: "Understood, but the board has no place for it yet",
  singleMoment: "Please give a start and an end, such as 10 to 11",
  feastDate: "Please give the date of this festival",
  otherPurpose: "For now there are times for opening a shop or business only",
  weekday: "The board cannot choose days of the week yet",
  timeToSkip: "Asteroid shows the good times instead",
};

const BOARD_PARTS: Readonly<Record<BoardPart, string>> = {
  pieces: "planets",
  dates: "dates",
  to: "last day",
  place: "place",
  hours: "hours",
};

const OFFER =
  "It can find dates for a planetary arrangement, or good times to open a shop or business.";

const placed: Phrasebook["placed"] = (id, chart, sign) =>
  `${PIECES[id].en} in ${signName(sign)}${inChart(chart)}`;

export const ENGLISH: Phrasebook = {
  clock,
  date,
  dateWithoutYear: ({ month: number, day }) => `${day} ${month(number)}`,
  dateAndClock: (day, time) => `${day}, ${time}`,
  weekdayAndDate: (weekday, day) => `${weekdayTerm(weekday).en}, ${day}`,
  tamilDate,
  at: (time) => `at ${time}`,
  until: (end) => `until ${end}`,
  since: (start) => `from ${start}`,
  fromTo: (start, end) => `from ${start} to ${end}`,
  allTheTime: () => "all the time",
  length: (total) => {
    const { days, hours, minutes } = lengthParts(total);
    const parts = [
      days > 0 ? counted(days, "day") : "",
      hours > 0 ? counted(hours, "hour") : "",
      minutes > 0 ? counted(minutes, "minute") : "",
    ];
    return parts.filter((part) => part !== "").join(" ") || "under a minute";
  },

  nakshatraAndPada: (nakshatra, pada) => `${nakshatraTerm(nakshatra).en}, pada ${pada}`,
  holds: (id, chart: ViewChart, span) =>
    `${chart === "D1" ? capital(piece(id)) : `The ${chart} ${PIECES[id].en}`} holds ${span}.`,

  fact,
  reason: (facts) => `${capital(list(facts))}.`,
  everyConditionMet: () => "Every condition of this rule is met.",
  source: (title, { unit, numbers, several, part }) =>
    `${title}, ${unit}${several ? "s" : ""} ${numbers}${part ? `, ${CITED_PARTS[part]}` : ""}`,
  inThisChart: (rule) => `${rule} is part of this chart.`,
  notInThisChart: (rule) => `${rule} is not part of this chart.`,
  supportiveOnly: () => "Asteroid shows supportive factors only.",
  thisChartHas: () => "This is what this chart has:",
  thisChartShows: (facts) => `In this chart, ${list(facts)}.`,

  limit,

  repeatedTime: (time) =>
    `Clocks were moved back on this date, so ${time} came twice. Which one is it?`,
  firstOfTwo: (time) => `The first ${time}, before clocks were moved back`,
  secondOfTwo: (time) => `The second ${time}, after clocks were moved back`,
  skippedTime: (time) =>
    `Clocks were moved forward on this date and skipped ${time}. Which clock was it read from?`,
  clockNotYetMoved: (time) => `${time} on a clock that had not been moved yet`,
  clockAlreadyMoved: (time) => `${time} on a clock that had already been moved forward`,

  suggestion: (changes, count) =>
    `${capital(list(changes.map(change)))}: ${counted(count, "good time")}`,
  whyUnavailable,
  placement: (id, chart, sign, wish) => `${placed(id, chart, sign)} (${WISHES[wish]})`,
  placed,

  wanted,
  allOf: (texts) => list(texts),
  anyOf: (texts) => list(texts, "or"),
  opening: () => "Opening a shop or business",
  ownerNakshatra: (nakshatra) => `The owner's nakshatra is ${nakshatraTerm(nakshatra).en}`,
  everyWeek: () => "This day in any week",
  aNakshatra: () => "The nakshatra",
  askWhich: (topic) => ASK_WHICH[topic],
  leftOut: (reason) => LEFT_OUT[reason],
  keptAsBefore: (parts) =>
    `Not in your question, so as before: ${list(parts.map((part) => BOARD_PARTS[part]))}.`,
  notAnswered: () => `Asteroid does not answer questions about this. ${OFFER}`,
  notAnsweredHealth: () =>
    `Asteroid does not answer questions about health. A doctor is the right person to ask. ${OFFER}`,
  doctorFirst: () =>
    "For a planned birth, the time range set by the doctor comes first. Looking inside that range will come in a later version.",
  questionTooLong: (limit) =>
    `This is longer than ${grouped(limit)} letters. Please ask in one or two sentences.`,
  nothingUnderstood: () =>
    "Nothing from this is on the board yet. Try a planet and a sign, such as the example.",
  reachOut: () =>
    "Thank you for writing this. You matter, and you do not have to carry this alone. Please talk to someone you trust now, and stay near them. If you may not be safe, call your local emergency number right away.",
  callForSupport: (number) => `In India, call Tele-MANAS on ${number}: free, day and night`,

  inBothCharts: (facts) => `In both charts, ${list(facts)}`,
  onBoardAndInChart: (facts) => `On your board and in this person's chart, ${list(facts)}`,
  rarity: ({ having, among, exact }) => {
    if (among === 1) return "Everyone in this collection";
    if (having === among) return "Nearly everyone in this collection";
    return `${exact ? "" : "About "}${having} in ${grouped(among)} people in this collection`;
  },
};
