import type { Board, PlaceChoice, Placement } from "../present/contract.ts";
import { readArrangement, type Statement } from "./arrangement.ts";
import { placementsFor, type Together } from "./boards.ts";
import { dayOfIso, isoOf, monthsLater, weekdayNumber } from "./calendar.ts";
import {
  type DateContext,
  type DateFound,
  type DateReading,
  daysOfTamilMonth,
  isSurelyMonth,
  readDates,
} from "./dates.ts";
import { type Answers, Draft } from "./draft.ts";
import { clockText, type Hours, readHours } from "./hours.ts";
import { type Item, itemsOf } from "./items.ts";
import { type Lexicon, lexiconOf, type Near } from "./lexicon.ts";
import { Line } from "./line.ts";
import type { Names } from "./names.ts";
import { readPlace } from "./place.ts";
import type { FindPlaces } from "./places.ts";
import { refusalOf } from "./refusal.ts";
import type { Asked, AskedBoards, BoardPart, Meaning, Question } from "./result.ts";
import type { Sense } from "./sense.ts";

/** Longer texts are not questions. The limit also keeps the work small. */
export const LONGEST_QUESTION = 600;

export interface AskContext {
  /** The local date, `YYYY-MM-DD`. Nothing here reads the clock. */
  readonly today: string;
  /** The board as it stands. Parts that the question does not name stay as they are. */
  readonly current: Board;
  readonly findPlaces: FindPlaces;
  /**
   * The first day of a Tamil month at a place, as `YYYY-MM-DD`. `month` 1 is Chithirai, and `year`
   * is the calendar year in which the month begins. Undefined outside the range of the engine.
   */
  readonly tamilMonthStart: (month: number, year: number, place: PlaceChoice) => string | undefined;
  /** Chosen options by question ID, from an earlier result for the same text. */
  readonly answers?: Answers;
}

export type Ask = (text: string, context: AskContext) => Asked;

/** Prepares the word lists once. The result only reads words; it never searches or calculates. */
export function createAsk(names: Names): Ask {
  const lexicon = lexiconOf(names);
  return (text, context) => {
    if (text.length > LONGEST_QUESTION) return { kind: "tooLong", limit: LONGEST_QUESTION };
    const items = correctedItems(text, lexicon, context);
    if (items.every(({ senses }) => senses.some(({ is }) => is === "mark"))) {
      return { kind: "empty" };
    }
    const refusal = refusalOf(items);
    if (refusal === "caesarean") return { kind: "doctorFirst" };
    if (refusal) return { kind: "notAnswered", why: refusal };
    return boardsFrom(new Line(text, items), lexicon, context);
  };
}

const spellingId = (start: number): string => `spelling@${start}`;

/** Reads the words, with the spellings that the user has already confirmed. */
function correctedItems(text: string, lexicon: Lexicon, context: AskContext): readonly Item[] {
  const plain = itemsOf(text, lexicon, context.findPlaces, new Map());
  const respelled = new Map<number, Near>();
  for (const { start, word, senses } of plain) {
    const answer = context.answers?.[spellingId(start)];
    if (answer === undefined || !word || senses.length > 0) continue;
    const near = lexicon.near(word)[answer];
    if (near) respelled.set(start, near);
  }
  return respelled.size > 0 ? itemsOf(text, lexicon, context.findPlaces, respelled) : plain;
}

function boardsFrom(line: Line, lexicon: Lexicon, context: AskContext): Asked {
  const draft = new Draft(line, context.answers ?? {});
  const { current } = context;
  const isOpening = readOpening(line, draft);
  const place = readPlace(line, draft);
  const today = dayOfIso(context.today);
  const starts = (month: number, year: number) => {
    const start = context.tamilMonthStart(month, year, place ?? current.place);
    return start === undefined ? undefined : dayOfIso(start);
  };
  const dateContext = { today, tamilMonthStart: starts };
  settleSharedNames(line, draft, dateContext, isOpening);
  const ownerNakshatra = readOwner(line, draft, isOpening);
  const found = datesOf(line, draft, readDates(line, dateContext));
  const hours = hoursOf(line, draft);
  const pieces = piecesOf(line, draft);
  const dates = weekdayWithin(line, draft, found, today);
  leaveRestOut(line, draft, lexicon);

  const unclear = draft.unclear();
  const isNew = pieces !== undefined || isOpening;
  if (!isNew && !place && !dates && !hours && ownerNakshatra === undefined) {
    if (
      draft.understood.length === 0 &&
      unclear.questions.every(({ about }) => about === "spelling")
    ) {
      return { kind: "nothingUnderstood", ...unclear };
    }
  }
  const range = rangeOf(dates, current, isOpening ? today : undefined);
  const kept: BoardPart[] = [];
  if (!isNew && current.placements.length > 0) kept.push("pieces");
  if (!dates) kept.push("dates");
  else if (dates.to === undefined) kept.push("to");
  if (!place) kept.push("place");
  if (!hours && current.hours) kept.push("hours");
  const placements = pieces ?? [isNew ? [] : current.placements];
  const boards = placements.flatMap((some) =>
    (hours ?? [undefined]).map((one): Board => {
      const { hours: before, ...rest } = current;
      const hourPart = one ? { hours: shownHours(one) } : before ? { hours: before } : {};
      return { ...rest, ...range, ...hourPart, place: place ?? current.place, placements: some };
    }),
  );
  const [first = current, ...others] = boards;
  const result: AskedBoards = {
    kind: "boards",
    purpose: isOpening ? "opening" : "arrangement",
    boards: [first, ...others],
    understood: draft.understood,
    kept,
    ...unclear,
  };
  return ownerNakshatra === undefined ? result : { ...result, ownerNakshatra };
}

/** "Open a shop", கடை திறக்க, or the shop alone. "Open" alone does not say what. */
function readOpening(line: Line, draft: Draft): boolean {
  const all = line.items.map((_, at) => at);
  const named = all.filter((at) => line.sense(at, "opening") || line.sense(at, "venture"));
  if (named.length === 0) return false;
  draft.understand([...named, ...all.filter((at) => line.sense(at, "begin"))], { kind: "opening" });
  return true;
}

/** The owner's star: "my star is Rohini". A star after a planet is where the planet should be. */
function readOwner(line: Line, draft: Draft, isOpening: boolean): number | undefined {
  if (!isOpening) return undefined;
  const all = line.items.map((_, at) => at);
  const word = all.find((at) => line.sense(at, "nakshatraWord"));
  const at = all.find((one) => {
    if (!line.sense(one, "nakshatra")) return false;
    const before = line.before(one);
    const lead = line.link(before, "in", "pre") ? line.before(before) : before;
    return !line.sense(lead, "piece");
  });
  const star = at === undefined ? undefined : line.sense(at, "nakshatra");
  if (at === undefined || !star) return undefined;
  const { nakshatra } = star;
  const used = word === undefined ? [at] : [at, word];
  draft.understand(used, { kind: "ownerNakshatra", nakshatra });
  return nakshatra;
}

const datesMeaning = ({ from, to }: DateReading): Meaning => ({
  kind: "dates",
  from: isoOf(from),
  ...(to === undefined ? {} : { to: isoOf(to) }),
});

function datesOf(line: Line, draft: Draft, found: readonly DateFound[]): DateReading | undefined {
  const real = found.filter(({ used, readings }) => {
    if (readings.length === 0) draft.leaveOut(used, "noSuchDate");
    return readings.length > 0 && !leftOutAsDenied(line, draft, used);
  });
  const used = real.flatMap((one) => one.used);
  const readings = areAlternatives(line, used) ? joined(narrowed(real)) : narrowed(real);
  if (readings.length === 0) return undefined;
  const chosen = draft.choose("dates", used, readings.map(datesMeaning));
  const dates = chosen === undefined ? undefined : readings[chosen];
  if (dates) draft.understand(used, datesMeaning(dates));
  return dates;
}

/** "Not in March": the board can only say where to look, not what to leave out. */
function leftOutAsDenied(line: Line, draft: Draft, used: readonly number[]): boolean {
  const not = line.denial(used);
  if (not !== undefined) draft.leaveOut([...used, not], "boardCannotHold");
  return not !== undefined;
}

/** Of "next year, in March 2027" only the narrower one is left. */
function narrowed(found: readonly DateFound[]): readonly DateReading[] {
  const all = found.flatMap(({ readings }) => readings);
  const left = found.flatMap(({ readings, relation }) =>
    readings.filter(
      (one) =>
        found.length < 2 || relation !== "during" || !all.some((other) => isWider(one, other)),
    ),
  );
  return [...new Map(left.map((one) => [`${one.from} ${one.to}`, one])).values()];
}

/** "March or April" is one range, because no day lies between them. */
function joined(readings: readonly DateReading[]): readonly DateReading[] {
  const inOrder = [...readings].sort((a, b) => a.from - b.from);
  const [first] = inOrder;
  const last = inOrder.at(-1);
  const touch = inOrder.every((one, at) => at === 0 || inOrder[at - 1]?.to === one.from - 1);
  return first && last && touch ? [{ from: first.from, to: last.to }] : readings;
}

function isWider(one: DateReading, other: DateReading): boolean {
  const [end, otherEnd] = [
    one.to ?? Number.POSITIVE_INFINITY,
    other.to ?? Number.POSITIVE_INFINITY,
  ];
  const covers = one.from <= other.from && end >= otherEnd;
  return covers && (one.from < other.from || end > otherEnd);
}

/** சித்திரை and கார்த்திகை are months as well as stars. Without a hint the user decides. */
function settleSharedNames(
  line: Line,
  draft: Draft,
  context: DateContext,
  isOpening: boolean,
): void {
  const hasStarWord = line.items.some((_, at) => line.sense(at, "nakshatraWord"));
  for (const at of line.items.keys()) {
    const month = line.sense(at, "tamilMonth");
    const star = line.sense(at, "nakshatra");
    if (!month || !star) continue;
    const days = isSurelyMonth(line, at) ? undefined : daysOfTamilMonth(month.month, context);
    if (hasStarWord || !days) {
      line.settle(at, hasStarWord ? "nakshatra" : "tamilMonth");
      continue;
    }
    const asStar: Meaning = isOpening
      ? { kind: "ownerNakshatra", nakshatra: star.nakshatra }
      : { kind: "beyond", what: "nakshatra" };
    const chosen = draft.choose("word", [at], [datesMeaning(days), asStar]);
    if (chosen !== undefined) line.settle(at, chosen === 0 ? "tamilMonth" : "nakshatra");
  }
}

/** A single range, or two joined by "or". More than one range otherwise is a question. */
function hoursOf(line: Line, draft: Draft): readonly Hours[] | undefined {
  const found = readHours(line);
  for (const { used, readings } of found) {
    if (readings.length === 0) draft.leaveOut(used, "boardCannotHold", "timeOfDayPoint");
  }
  const real = found.filter(
    ({ used, readings }) => readings.length > 0 && !leftOutAsDenied(line, draft, used),
  );
  const used = real.flatMap((one) => one.used);
  const readings = real.flatMap((one) => one.readings);
  if (readings.length === 0) return undefined;
  const meaning = (hours: Hours): Meaning => ({ kind: "hours", ...shownHours(hours) });
  const single = real.every((one) => one.readings.length === 1);
  if (single && real.length > 1 && areAlternatives(line, used)) {
    for (const one of real)
      for (const hours of one.readings) draft.understand(one.used, meaning(hours));
    return readings;
  }
  const chosen = draft.choose("hours", used, readings.map(meaning));
  const hours = chosen === undefined ? undefined : readings[chosen];
  if (!hours) return undefined;
  draft.understand(used, meaning(hours));
  return [hours];
}

function areAlternatives(line: Line, used: readonly number[]): boolean {
  if (used.length < 2) return false;
  const between = line.items.slice(Math.min(...used), Math.max(...used));
  return between.some(({ senses }) =>
    senses.some((sense) => sense.is === "link" && (sense.link === "or" || sense.link === "and")),
  );
}

const shownHours = ({ from, to }: Hours) => ({ from: clockText(from), to: clockText(to) });

/** The pieces for each board. Undefined when the question places nothing. */
function piecesOf(line: Line, draft: Draft): readonly (readonly Placement[])[] | undefined {
  const readings = readArrangement(line);
  if ("kind" in readings) {
    draft.leaveOut(readings.used, "tooManyReadings");
    return undefined;
  }
  const [only] = readings;
  if (!only) return undefined;
  const used = [
    ...new Set(readings.flatMap(({ statements }) => statements.flatMap((one) => one.used))),
  ];
  const options = readings.map(({ either }): Meaning => ({ kind: "pieces", either }));
  const chosen = draft.choose("pieces", used, options);
  const reading = chosen === undefined ? undefined : readings[chosen];
  if (!reading) return [[]];
  const whole = placementsFor(reading.either);
  const complete = reading.statements.every(({ either }) => either.length > 0);
  if (complete && whole !== "tooMany" && whole.length > 0) {
    if (reading.either.length > 1 && reading.statements.length > 1) {
      // With an "or" between them the statements are not all wanted, so they stay together.
      const all = reading.statements.flatMap((one) => one.used);
      draft.understand(all, { kind: "pieces", either: reading.either });
      return whole;
    }
    for (const one of reading.statements) {
      draft.understand(one.used, { kind: "pieces", either: one.either });
    }
    return whole;
  }
  return withoutTrouble(reading.statements, draft);
}

/** Adds one statement after the other and leaves out those that the board cannot take. */
function withoutTrouble(
  statements: readonly Statement[],
  draft: Draft,
): readonly (readonly Placement[])[] {
  let either: readonly Together[] = [[]];
  let placements: readonly (readonly Placement[])[] = [[]];
  for (const one of statements) {
    const next = either.flatMap((wishes) => one.either.map((more) => [...wishes, ...more]));
    const found = one.either.length === 0 ? undefined : placementsFor(next);
    if (found === undefined) draft.leaveOut(one.used, "boardCannotHold");
    else if (found === "tooMany") draft.leaveOut(one.used, "tooManyBoards");
    else if (found.length === 0) draft.leaveOut(one.used, "contradiction");
    else {
      draft.understand(one.used, { kind: "pieces", either: one.either });
      either = next;
      placements = found;
    }
  }
  return placements;
}

/** A weekday picks one day from a week, agrees with a date, or has no place on the board. */
function weekdayWithin(
  line: Line,
  draft: Draft,
  dates: DateReading | undefined,
  today: number,
): DateReading | undefined {
  const at = line.items.findIndex((_, index) => isWeekday(line, index));
  const found = line.sense(at, "weekday");
  if (!found) return dates;
  if (leftOutAsDenied(line, draft, [at])) return dates;
  const beyond = { kind: "beyond", what: "weekday" } as const;
  if (found.every || (dates && (dates.to === undefined || dates.to - dates.from > 6))) {
    draft.leaveOut([at], "boardCannotHold", "weekday");
    return dates;
  }
  const from = dates?.from ?? today + 1;
  const day = from + ((found.weekday - weekdayNumber(from) + 7) % 7);
  const one = { from: day, to: day };
  if (dates) {
    if (dates.to !== undefined && day > dates.to) {
      draft.leaveOut([at], "contradiction");
      return dates;
    }
    draft.understand([at], datesMeaning(one));
    return one;
  }
  // "On Friday" is this Friday to some and any Friday to others.
  const chosen = draft.choose("dates", [at], [datesMeaning(one), beyond]);
  if (chosen === undefined) return undefined;
  if (chosen === 1) {
    draft.leaveOut([at], "boardCannotHold", "weekday");
    return undefined;
  }
  draft.understand([at], datesMeaning(one));
  return one;
}

/** சனி alone is Saturn without a place. சனி காலை is Saturday morning. */
function isWeekday(line: Line, at: number): boolean {
  if (!line.sense(at, "weekday")) return false;
  if (!line.sense(at, "piece")) return true;
  return line.items[at + 1]?.senses.some(({ is }) => is === "dayPart") ?? false;
}

/** Dates for the board. An open end keeps the board's own, or runs for a year. */
function rangeOf(
  dates: DateReading | undefined,
  current: Board,
  notBefore: number | undefined,
): Pick<Board, "from" | "to"> {
  if (!dates) return { from: current.from, to: current.to };
  const before = dayOfIso(current.to);
  const to = dates.to ?? (before > dates.from ? before : monthsLater(dates.from, 12) - 1);
  // Nobody opens a shop in the past: "this year" starts today.
  const from =
    notBefore !== undefined && to >= notBefore ? Math.max(dates.from, notBefore) : dates.from;
  return { from: isoOf(from), to: isoOf(to) };
}

/** Whatever nobody took is shown to the user, unless it changes nothing (ASK-004). */
function leaveRestOut(line: Line, draft: Draft, lexicon: Lexicon): void {
  for (const [at, item] of line.items.entries()) {
    if (line.isTaken(at)) continue;
    if (item.senses.some(changesNothing(line, at))) {
      draft.passOver(item);
      continue;
    }
    const beyond = item.senses.find((sense) => sense.is === "beyond");
    if (beyond) draft.leaveOut([at], "boardCannotHold", beyond.what);
    else if (item.senses.some(({ is }) => is === "nakshatra")) {
      draft.leaveOut([at], "boardCannotHold", "nakshatra");
    } else if (item.senses.some(({ is }) => ["child", "birth", "sex"].includes(is))) {
      draft.leaveOut([at], "boardCannotHold", "purpose");
    } else draft.leaveOut([at], item.senses.length === 0 ? "unknown" : "incomplete");
    if (item.senses.length === 0) askForSpelling(item, draft, lexicon);
  }
}

function askForSpelling({ text, start, end, word }: Item, draft: Draft, lexicon: Lexicon): void {
  const near = word ? lexicon.near(word) : [];
  if (near.length === 0) return;
  const options = near.map((one): Meaning => ({ kind: "word", word: one.word }));
  const question: Question = {
    id: spellingId(start),
    about: "spelling",
    options,
    text,
    start,
    end,
  };
  draft.ask(question);
}

const changesNothing =
  (line: Line, at: number) =>
  (sense: Sense): boolean => {
    switch (sense.is) {
      case "filler":
      case "mark":
      case "signWord":
      case "each":
      case "dateWord":
      case "nakshatraWord":
        return true;
      case "link":
        return ["in", "to", "from", "and", "or", "with"].includes(sense.link);
      case "which":
        return sense.step === 0;
      case "unit":
        // "Which month", எந்த வருஷம் and "a good day" ask when, and so does every question.
        return (
          sense.unit === "day" || /^(?:which|what|any|எந்த)$/i.test(line.items[at - 1]?.text ?? "")
        );
      default:
        return false;
    }
  };
