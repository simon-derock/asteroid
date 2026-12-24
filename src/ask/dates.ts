import {
  type Days,
  dayOf,
  monthsLater,
  partsOfDay,
  weekdayNumber,
  withinRange,
} from "./calendar.ts";
import type { Line } from "./line.ts";
import type { Unit } from "./sense.ts";

/** The first day of a Tamil month, as a day number. `year` is the calendar year it begins in. */
export type TamilMonthStart = (month: number, year: number) => number | undefined;

export interface DateContext {
  readonly today: number;
  readonly tamilMonthStart: TamilMonthStart;
}

/** One reading of a date expression. An open end is for the board to fill. */
export interface DateReading {
  readonly from: number;
  readonly to: number | undefined;
}

/** A date expression with every way to read it. No readings means there is no such date. */
export interface DateFound {
  readonly used: readonly number[];
  readonly relation: Relation;
  readonly readings: readonly DateReading[];
}

interface MonthName {
  readonly tamil: boolean;
  readonly month: number;
}

/** A date with parts missing, as people leave them out: "March", "the 5th", "Pongal". */
interface Partial {
  readonly kind: "partial";
  readonly year?: number;
  readonly month?: MonthName;
  readonly day?: number;
  /** -1, 0 or 1 for last, this and next. `coming` is the one that comes first. */
  readonly which?: { readonly step: number; readonly coming: boolean };
}

type When =
  | Partial
  /** புத்தாண்டு is 1 January as well as the first day of Chithirai. */
  | { readonly kind: "either"; readonly parts: readonly Partial[] }
  | { readonly kind: "days"; readonly readings: readonly Days[] }
  /** "3 months", counted from today. */
  | { readonly kind: "length"; readonly count: number; readonly unit: Unit };

interface Operand {
  readonly when: When;
  readonly used: readonly number[];
  /** The last item that belongs to it. */
  readonly end: number;
}

export type Relation = "during" | "before" | "until" | "from" | "after";

interface Expression {
  readonly used: readonly number[];
  readonly relation: Relation;
  readonly start: When;
  readonly end?: When;
}

const LONGEST_COUNT = 200;
/** February has 28 days, and a Tamil month at least 29. */
const SHORTEST_MONTH = 28;

/** Every date expression in the line. Takes the words it uses. */
export function readDates(line: Line, context: DateContext): readonly DateFound[] {
  const expressions: Expression[] = [];
  for (let at = 0; at < line.items.length; at += 1) {
    const found = rangeAt(line, at, context) ?? singleAt(line, at, context);
    if (!found) continue;
    line.take(found.used);
    expressions.push(found);
  }
  return withYearShared(expressions).map((expression) => ({
    used: expression.used,
    relation: expression.relation,
    readings: readingsOf(expression, context),
  }));
}

/** "In March … next year": a year on its own completes a date that has none. */
function withYearShared(expressions: readonly Expression[]): readonly Expression[] {
  const years = expressions.filter(({ start, end }) => !end && isYearOnly(start));
  const [year] = years;
  if (!year || years.length > 1 || year.start.kind !== "partial") return expressions;
  const others = expressions.filter((one) => one !== year);
  const [other] = others;
  if (!other || others.length > 1 || !lacksYear(other.start)) return expressions;
  const complete = (when: When): When =>
    when.kind === "partial" && year.start.kind === "partial" && year.start.year !== undefined
      ? { kind: "partial", year: year.start.year, ...definedParts(when) }
      : when;
  const used = [...year.used, ...other.used];
  const end = other.end ? { end: complete(other.end) } : {};
  return [{ relation: other.relation, start: complete(other.start), used, ...end }];
}

function definedParts({ month, day }: Partial): Pick<Partial, "month" | "day"> {
  return { ...(month ? { month } : {}), ...(day === undefined ? {} : { day }) };
}

const isYearOnly = (when: When): boolean =>
  when.kind === "partial" && when.year !== undefined && !when.month && when.day === undefined;
const lacksYear = (when: When): boolean => when.kind === "partial" && when.year === undefined;

// Reading the words.

/** "March to May", "5 முதல் 10 மார்ச் வரை", "between Pongal and April". */
function rangeAt(line: Line, at: number, context: DateContext): Expression | undefined {
  const between = line.link(at, "between", "pre");
  const lead = between || line.link(at, "from", "pre") || line.link(at, "in", "pre");
  const first = lead ? line.after(at) : at;
  const start = operandAt(line, first, context) ?? bareDayAt(line, first);
  if (!start) return undefined;
  const joint = jointAfter(line, start.end, between) ?? bothAnd(line, start, context);
  if (!joint) return undefined;
  const end = operandAt(line, joint.next, context) ?? bareDayAt(line, joint.next);
  if (!end) return undefined;
  const shared = sharedParts(start.when, end.when);
  if (!shared) return undefined;
  const used = [...(lead ? [at] : []), ...start.used, ...joint.used, ...end.used];
  const until = line.after(end.end);
  if (line.link(until, "until", "post") || line.link(until, "between", "post")) used.push(until);
  return { used, relation: "during", start: shared.start, end: shared.end };
}

/** மார்ச்சுக்கும் மேக்கும் இடையில்: each end has its own "and", and "between" stands last. */
function bothAnd(line: Line, start: Operand, context: DateContext) {
  const next = line.after(start.end);
  const end = line.ends(start.end, "and") ? operandAt(line, next, context) : undefined;
  if (!end || !line.ends(end.end, "and")) return undefined;
  return line.link(line.after(end.end), "between", "post") ? { used: [], next } : undefined;
}

/** What joins the two ends of a range, and where the second end starts. */
function jointAfter(line: Line, end: number, between: boolean) {
  const next = line.after(end);
  const joins =
    line.link(next, "to", "pre") ||
    line.link(next, "until", "pre") ||
    isFrom(line, next) ||
    line.mark(next) === "dash" ||
    (between && line.link(next, "and"));
  if (joins) return { used: [next], next: line.after(next) };
  return line.ends(end, "from") ? { used: [], next } : undefined;
}

/** Gives each end of a range what only the other one says: "5 to 10 March", "March to May 2027". */
function sharedParts(start: When, end: When) {
  if (start.kind !== "partial" || end.kind !== "partial") {
    return start.kind === "partial" && !start.month && start.day !== undefined
      ? undefined
      : { start, end };
  }
  const onlyDays = !start.month && !end.month && start.year === undefined && end.year === undefined;
  if (onlyDays) return undefined;
  if (end.day !== undefined && !end.month && start.month) {
    if (start.day === undefined || end.day <= start.day) return undefined;
    return { start, end: { ...end, month: start.month, ...yearOf(start) } };
  }
  if (start.day !== undefined && !start.month) {
    if (!end.month || end.day === undefined || end.day <= start.day) return undefined;
    return { start: { ...start, month: end.month, ...yearOf(end) }, end };
  }
  return { start, end };
}

const yearOf = ({ year }: Partial) => (year === undefined ? {} : { year });

/** One date with what stands before or after it: "before March", பொங்கலுக்கு முன். */
function singleAt(line: Line, at: number, context: DateContext): Expression | undefined {
  const lead = leadAt(line, at);
  const operand = operandAt(line, lead ? line.after(at) : at, context);
  if (!operand) return undefined;
  const { when, end } = operand;
  const used = [...(lead ? [at] : []), ...operand.used];
  const next = line.after(end);
  const trail = trailAt(line, next);
  if (when.kind === "length") return lengthExpression(line, { when, used, end }, lead, next, trail);
  if (lead && lead !== "during") return { used, relation: lead, start: when };
  if (trail) return { used: [...used, next], relation: trail, start: when };
  if (line.ends(end, "until") || line.ends(end, "within")) {
    return { used, relation: "until", start: when };
  }
  return { used, relation: line.ends(end, "from") ? "from" : "during", start: when };
}

function leadAt(line: Line, at: number): Relation | undefined {
  if (line.link(at, "before", "pre")) return "before";
  if (line.link(at, "until", "pre") || line.link(at, "within", "pre")) return "until";
  if (line.link(at, "after", "pre")) return "after";
  if (line.link(at, "from", "pre")) return "from";
  return line.link(at, "in", "pre") ? "during" : undefined;
}

function trailAt(line: Line, at: number): Relation | undefined {
  if (line.link(at, "before", "post")) return "before";
  if (line.link(at, "until", "post") || line.link(at, "within", "post")) return "until";
  if (line.link(at, "after", "post")) return "after";
  return isFrom(line, at) ? "from" : undefined;
}

/** "Within 3 months" and "in 3 months" are a range; "3 months" alone says nothing. */
function lengthExpression(
  line: Line,
  { when, used, end }: Operand,
  lead: Relation | undefined,
  next: number,
  trail: Relation | undefined,
): Expression | undefined {
  if (lead === "after" || trail === "after") {
    return { used: trail ? [...used, next] : used, relation: "after", start: when };
  }
  if (trail === "until") return { used: [...used, next], relation: "during", start: when };
  const within = line.ends(end, "within") || line.ends(end, "in") || lead !== undefined;
  return within ? { used, relation: "during", start: when } : undefined;
}

function operandAt(line: Line, at: number, context: DateContext): Operand | undefined {
  return (
    writtenAt(line, at, context) ??
    fromTodayAt(line, at, context) ??
    twoFeastsAt(line, at) ??
    countedAt(line, at, context) ??
    yearFirstAt(line, at, context) ??
    monthFirstAt(line, at, context) ??
    dayFirstAt(line, at, context) ??
    weekdayAt(line, at, context)
  );
}

/** `15/3/2027`, `2027-03-15`, `15/3`. Day first and month first are both kept when both exist. */
function writtenAt(line: Line, at: number, context: DateContext): Operand | undefined {
  const written = line.sense(at, "writtenDate");
  if (!written) return undefined;
  const [first = 0, second = 0, third] = written.parts;
  const orders: (readonly [number, number])[] = written.yearFirst
    ? [[third ?? 0, second]]
    : [
        [first, second],
        [second, first],
      ];
  const years = written.yearFirst ? [first] : third === undefined ? undefined : [fullYear(third)];
  const readings = orders.flatMap(([day, month]) => {
    if (years) return years.flatMap((year) => wholeDay(dayOf(year, month, day)));
    return resolved({ kind: "partial", month: { tamil: false, month }, day }, context);
  });
  const same = (one: Days) => readings.findIndex((other) => other.from === one.from);
  const distinct = readings.filter((one, index) => same(one) === index);
  return { when: { kind: "days", readings: distinct }, used: [at], end: at };
}

const wholeDay = (day: number | undefined): Days[] =>
  day === undefined ? [] : [{ from: day, to: day }];

/** Two digits mean this century: `15/3/27`. */
const fullYear = (year: number): number => (year < 100 ? 2000 + year : year);

function fromTodayAt(line: Line, at: number, { today }: DateContext): Operand | undefined {
  const found = line.sense(at, "dayFromToday");
  if (!found) return undefined;
  const day = today + found.days;
  return { when: { kind: "days", readings: [{ from: day, to: day }] }, used: [at], end: at };
}

/** "3 months", "next 3 months", "next month", "this week". Years are left to `yearAt`. */
function countedAt(line: Line, at: number, context: DateContext): Operand | undefined {
  const which = line.sense(at, "which");
  const second = which ? line.after(at) : at;
  const count = line.sense(second, "number");
  const unitAt = count ? line.after(second) : second;
  const unit = line.sense(unitAt, "unit");
  if (!unit) return undefined;
  const lead = which ? [at] : [];
  // "The second week of February" is not two weeks, and "the last week of January" not last week.
  if (count && isOrdinal(line, second)) return undefined;
  if (which && unit.unit === "week" && monthNameAt(line, line.after(unitAt))) return undefined;
  if (count) {
    if (count.value < 1 || count.value > LONGEST_COUNT) return undefined;
    // "In 3 months" needs its "in", but "next 3 months" is complete.
    const length: When = { kind: "length", count: count.value, unit: unit.unit };
    const when: When =
      which?.step === 1 ? { kind: "days", readings: [lengthFrom(length, context.today)] } : length;
    return { when, used: [...lead, second, unitAt], end: unitAt };
  }
  if (!which || unit.unit === "year") return undefined;
  const days = stepped(unit.unit, which.step, context.today);
  return { when: { kind: "days", readings: [days] }, used: [at, unitAt], end: unitAt };
}

function isOrdinal(line: Line, at: number): boolean {
  const number = line.sense(at, "number");
  return (
    number?.ordinal === true || line.ends(at, "ordinal") || line.sense(at, "link") !== undefined
  );
}

/** முதல் is "from" after a date, but "first" in முதல் வாரம். */
function isFrom(line: Line, at: number): boolean {
  if (!line.link(at, "from", "post")) return false;
  return !line.sense(at, "number") || !line.sense(line.after(at), "unit");
}

function lengthFrom({ count, unit }: { count: number; unit: Unit }, today: number): Days {
  if (unit === "day") return { from: today, to: today + count };
  if (unit === "week") return { from: today, to: today + 7 * count };
  return { from: today, to: monthsLater(today, unit === "month" ? count : 12 * count) };
}

/** Weeks run from Monday to Sunday. */
function stepped(unit: Exclude<Unit, "year">, step: number, today: number): Days {
  if (unit === "day") return { from: today + step, to: today + step };
  if (unit === "week") {
    const monday = today - ((weekdayNumber(today) + 5) % 7) + 7 * step;
    return { from: monday, to: monday + 6 };
  }
  const first = monthsLater(today - partsOfDay(today).day + 1, step);
  return { from: first, to: monthsLater(first, 1) - 1 };
}

/** "2027", "2027ஆம் ஆண்டு", "next year". 1899 is read too, so that it is refused as a whole date. */
function yearAt(line: Line, at: number, { today }: DateContext) {
  const number = line.sense(at, "number");
  const next = line.after(at);
  const unit = line.sense(next, "unit")?.unit === "year";
  if (number && number.value >= 1000 && number.value <= 2999) {
    return { year: number.value, used: unit ? [at, next] : [at], end: unit ? next : at };
  }
  const which = line.sense(at, "which");
  if (!which || !unit) return undefined;
  return { year: partsOfDay(today).year + which.step, used: [at, next], end: next };
}

function yearFirstAt(line: Line, at: number, context: DateContext): Operand | undefined {
  const year = yearAt(line, at, context);
  if (!year) return undefined;
  const next = line.after(year.end);
  const month = monthNameAt(line, next) ?? feastAt(line, next);
  if (!month || monthNameAt(line, next)?.which) {
    return {
      when: { kind: "partial", year: year.year },
      used: year.used,
      end: year.end,
    };
  }
  const day = month.day === undefined ? dayInMonthAt(line, line.after(month.end)) : undefined;
  return {
    when: {
      kind: "partial",
      year: year.year,
      month: month.name,
      ...dayPart(day?.day ?? month.day),
    },
    used: [...year.used, ...month.used, ...(day?.used ?? [])],
    end: day?.end ?? month.end,
  };
}

const dayPart = (day: number | undefined) => (day === undefined ? {} : { day });

/** "March", "next March", "March 5, 2027", "தை மாதம் 5", "Pongal 2027". */
function monthFirstAt(line: Line, at: number, context: DateContext): Operand | undefined {
  const month = monthNameAt(line, at) ?? feastAt(line, at);
  if (!month) return undefined;
  const known = month.day === undefined && !month.closed;
  const day = known ? dayInMonthAt(line, line.after(month.end)) : undefined;
  const end = day?.end ?? month.end;
  const comma = day && line.mark(line.after(end)) === "comma" ? [line.after(end)] : [];
  const year = yearAt(line, line.after(comma[0] ?? end), context);
  return {
    when: {
      kind: "partial",
      month: month.name,
      ...(month.which ? { which: month.which } : {}),
      ...dayPart(day?.day ?? month.day),
      ...(year ? { year: year.year } : {}),
    },
    used: [...month.used, ...(day?.used ?? []), ...(year ? [...comma, ...year.used] : [])],
    end: year?.end ?? end,
  };
}

/** "5 March 2027", "1st of March", "5ஆம் தேதி". */
function dayFirstAt(line: Line, at: number, context: DateContext): Operand | undefined {
  const day = dayInMonthAt(line, at);
  if (!day) return undefined;
  const month = monthNameAt(line, line.after(day.end));
  if (!month || month.which) {
    const complete = day.used.length > 1;
    return complete
      ? { when: { kind: "partial", day: day.day }, used: day.used, end: day.end }
      : undefined;
  }
  const year = yearAt(line, line.after(month.end), context);
  return {
    when: {
      kind: "partial",
      month: month.name,
      day: day.day,
      ...(year ? { year: year.year } : {}),
    },
    used: [...day.used, ...month.used, ...(year?.used ?? [])],
    end: year?.end ?? month.end,
  };
}

interface MonthFound {
  readonly name: MonthName;
  readonly used: readonly number[];
  readonly end: number;
  readonly day?: number;
  readonly which?: { readonly step: number; readonly coming: boolean };
  /** An ending after the name closes it: மார்ச்சில் 11ல் is not 11 March. */
  readonly closed?: boolean;
}

function monthNameAt(line: Line, at: number): MonthFound | undefined {
  const which = line.sense(at, "which");
  const nameAt = which ? line.after(at) : at;
  const month = line.sense(nameAt, "month");
  const tamil = line.sense(nameAt, "tamilMonth");
  const name = month ?? tamil;
  if (!name) return undefined;
  const next = line.after(nameAt);
  const word = line.sense(next, "unit")?.unit === "month";
  const end = word ? next : nameAt;
  return {
    name: { tamil: !month, month: name.month },
    used: [...(which ? [at] : []), nameAt, ...(word ? [next] : [])],
    end,
    closed: line.ends(end, "in"),
    ...(which ? { which: { step: which.step, coming: which.coming === true } } : {}),
  };
}

function feastAt(line: Line, at: number): MonthFound | undefined {
  const [feast, other] = feastsAt(line, at);
  if (!feast || other) return undefined;
  const { tamil, month, day } = feast;
  return { name: { tamil, month }, day, used: [at], end: at };
}

/** Whether சித்திரை has something beside it that only a month can have: மாதம், a day, முதல். */
export function isSurelyMonth(line: Line, at: number): boolean {
  const next = line.after(at);
  const before = line.before(at);
  return (
    line.sense(next, "unit")?.unit === "month" ||
    line.sense(before, "which") !== undefined ||
    dayInMonthAt(line, next) !== undefined ||
    dayInMonthAt(line, before) !== undefined ||
    trailAt(line, next) !== undefined ||
    jointAfter(line, at, false) !== undefined ||
    line.link(before, "to", "pre")
  );
}

/** The coming days of a Tamil month. */
export function daysOfTamilMonth(month: number, context: DateContext): Days | undefined {
  return resolvedPartial({ kind: "partial", month: { tamil: true, month } }, context)[0];
}

function feastsAt(line: Line, at: number) {
  if (line.isTaken(at)) return [];
  return line.items[at]?.senses.filter((sense) => sense.is === "feast") ?? [];
}

function twoFeastsAt(line: Line, at: number): Operand | undefined {
  const feasts = feastsAt(line, at);
  if (feasts.length < 2) return undefined;
  const parts = feasts.map(
    ({ tamil, month, day }): Partial => ({ kind: "partial", month: { tamil, month }, day }),
  );
  return { when: { kind: "either", parts }, used: [at], end: at };
}

/** A number that can be a day of a month: not an hour, a house or a length. */
function dayInMonthAt(line: Line, at: number) {
  const number = line.sense(at, "number");
  // முதல் after a month is "from", not the first.
  if (!number || line.sense(at, "link") || number.value < 1 || number.value > 32) return undefined;
  const next = line.after(at);
  if (line.sense(next, "dateWord")) return { day: number.value, used: [at, next], end: next };
  if (startsHours(line, at, number.value)) return undefined;
  const other =
    line.sense(next, "meridiem") ??
    line.sense(next, "clockWord") ??
    line.sense(next, "houseWord") ??
    line.sense(next, "unit");
  return other ? undefined : { day: number.value, used: [at], end: at };
}

/** "9 to 5" and "9 to 11 am" are hours, also right after a month. */
function startsHours(line: Line, at: number, first: number): boolean {
  const joint = jointAfter(line, at, false);
  if (!joint) return false;
  const last = line.sense(joint.next, "number");
  const next = line.after(joint.next);
  const isTime = line.sense(next, "meridiem") ?? line.sense(next, "clockWord");
  return (
    line.sense(joint.next, "clock") !== undefined ||
    (last !== undefined && (last.value <= first || isTime !== undefined))
  );
}

/** A number that may be a day if the other end of the range names the month. */
function bareDayAt(line: Line, at: number): Operand | undefined {
  const day = dayInMonthAt(line, at);
  return day && { when: { kind: "partial", day: day.day }, used: day.used, end: day.end };
}

/** "Next Friday" may be the coming one or the one in the week after. */
function weekdayAt(line: Line, at: number, { today }: DateContext): Operand | undefined {
  const which = line.sense(at, "which");
  const nameAt = line.after(at);
  const weekday = which && line.sense(nameAt, "weekday");
  if (!weekday || weekday.every || isPlacedPlanet(line, nameAt)) return undefined;
  const ahead = (weekday.weekday - weekdayNumber(today) + 7) % 7 || 7;
  const week = stepped("week", which.step, today);
  const inWeek = week.from + ((weekday.weekday + 5) % 7);
  const coming = which.step === 0 && inWeek >= today ? inWeek : today + ahead;
  const days =
    which.step === -1
      ? [coming - 7]
      : which.coming || which.step === 0
        ? [coming]
        : [coming, inWeek];
  const readings = [...new Set(days)].map((day) => ({ from: day, to: day }));
  return { when: { kind: "days", readings }, used: [at, nameAt], end: nameAt };
}

/** சனி is Saturn as well as Saturday. Before a sign or a house it is the planet. */
function isPlacedPlanet(line: Line, at: number): boolean {
  if (!line.sense(at, "piece")) return false;
  const next = line.after(at);
  return line.sense(next, "sign") !== undefined || line.ends(next, "in");
}

// Working out the days.

function readingsOf(expression: Expression, context: DateContext): readonly DateReading[] {
  const { relation, start, end } = expression;
  const readings = end
    ? rangesBetween(start, end, context)
    : resolved(start, context).flatMap((days) => listOf(related(days, relation, context.today)));
  return readings.flatMap(({ from, to }) => {
    const cut = withinRange({ from, to: to ?? from });
    return cut ? [{ from: cut.from, to: to === undefined ? undefined : cut.to }] : [];
  });
}

function related(days: Days, relation: Relation, today: number): DateReading | undefined {
  switch (relation) {
    case "during":
      return days;
    case "before":
      return days.from > today ? { from: today, to: days.from - 1 } : undefined;
    case "until":
      return days.to >= today ? { from: today, to: days.to } : undefined;
    case "from":
      return { from: days.from, to: undefined };
    case "after":
      return { from: days.to + 1, to: undefined };
  }
}

function rangesBetween(start: When, end: When, context: DateContext): readonly Days[] {
  if (start.kind === "partial" && start.year === undefined) {
    const { year } = end.kind === "partial" ? end : {};
    if (year !== undefined) {
      // "December to March 2027" starts in the year before.
      const [last] = resolved(end, context);
      const starts = [year, year - 1].flatMap((one) => resolved({ ...start, year: one }, context));
      const first = starts.find(({ from }) => last !== undefined && from <= last.to);
      return first && last ? [{ from: first.from, to: last.to }] : [];
    }
  }
  return resolved(start, context).flatMap(({ from }) =>
    resolved(end, { ...context, today: from })
      .filter(({ to }) => to >= from)
      .map(({ to }) => ({ from, to })),
  );
}

function resolved(when: When, context: DateContext): readonly Days[] {
  switch (when.kind) {
    case "days":
      return when.readings;
    case "length":
      return [lengthFrom(when, context.today)];
    case "either":
      return when.parts.flatMap((part) => resolvedPartial(part, context));
    case "partial":
      return resolvedPartial(when, context);
  }
}

function resolvedPartial(partial: Partial, context: DateContext): readonly Days[] {
  const { today } = context;
  const { year, month, day, which } = partial;
  const thisYear = partsOfDay(today).year;
  if (year !== undefined && !month) {
    const from = dayOf(year, 1, 1);
    const to = dayOf(year, 12, 31);
    return from === undefined || to === undefined ? [] : [{ from, to }];
  }
  if (!month) return day === undefined ? [] : comingDayOfMonth(day, today);
  const inYear = (one: number) => daysInMonth(month, day, one, context);
  if (year !== undefined) return listOf(inYear(year));
  const years = [-1, 0, 1, 2].map((step) => inYear(thisYear + step));
  const found = years.filter((days) => days !== undefined);
  if (which === undefined) return listOf(found.find(({ to }) => to >= today));
  if (which.step === 0) return listOf(years[1]);
  if (which.step === -1) return listOf(found.findLast(({ to }) => to < today));
  const coming = found.find(({ from }) => from > today);
  const next = years[2];
  if (which.coming || !coming || !next || coming.from === next.from) return listOf(coming);
  return [coming, next];
}

const listOf = <T>(found: T | undefined): readonly T[] => (found === undefined ? [] : [found]);

function comingDayOfMonth(day: number, today: number): readonly Days[] {
  const first = today - partsOfDay(today).day + 1;
  for (let months = 0; months <= 2; months += 1) {
    const { year, month } = partsOfDay(monthsLater(first, months));
    const found = dayOf(year, month, day);
    if (found !== undefined && found >= today) return [{ from: found, to: found }];
  }
  return [];
}

/** A whole month, or one day in it, for the calendar year in which the month begins. */
function daysInMonth(
  { tamil, month }: MonthName,
  day: number | undefined,
  year: number,
  { tamilMonthStart }: DateContext,
): Days | undefined {
  const from = tamil ? tamilMonthStart(month, year) : dayOf(year, month, 1);
  if (from === undefined) return undefined;
  // Every month has these days, so the start of the next one is not needed.
  if (day !== undefined && day <= SHORTEST_MONTH)
    return { from: from + day - 1, to: from + day - 1 };
  // Margazhi begins in December and Thai in January. Panguni begins in March, Chithirai in April.
  const nextStart = () => tamilMonthStart((month % 12) + 1, month === 9 ? year + 1 : year);
  const after = tamil ? nextStart() : monthsLater(from, 1);
  if (after === undefined) return undefined;
  if (day === undefined) return { from, to: after - 1 };
  const one = from + day - 1;
  return one < after ? { from: one, to: one } : undefined;
}
