import type { Line } from "./line.ts";
import type { DayPart } from "./sense.ts";

/** Local clock times in minutes. `to` is not included, and may lie before `from` (past midnight). */
export interface Hours {
  readonly from: number;
  readonly to: number;
}

export interface HoursFound {
  readonly used: readonly number[];
  /** Two when "9 to 11" can be morning or evening. None for a single moment such as "at 10 am". */
  readonly readings: readonly Hours[];
}

const HOUR = 60;
export const DAY = 24 * HOUR;
const LONGEST = 12 * HOUR;

/**
 * What the words for parts of a day mean on the board. This is our own choice, not a source's:
 * four parts that cover the day without a gap, plus daytime and the hours before sunrise.
 */
export const DAY_PARTS: Readonly<Record<DayPart, Hours>> = {
  earlyMorning: { from: 4 * HOUR, to: 6 * HOUR },
  morning: { from: 6 * HOUR, to: 12 * HOUR },
  afternoon: { from: 12 * HOUR, to: 16 * HOUR },
  evening: { from: 16 * HOUR, to: 20 * HOUR },
  night: { from: 20 * HOUR, to: 4 * HOUR },
  day: { from: 6 * HOUR, to: 18 * HOUR },
};

/** Hours that people name with each part, which is wider: மாலை 7 மணி, இரவு 1 மணி. */
const NAMED_WITH: Readonly<Record<DayPart, (minutes: number) => boolean>> = {
  earlyMorning: (minutes) => minutes >= 2 * HOUR && minutes < 8 * HOUR,
  morning: (minutes) => minutes >= 3 * HOUR && minutes <= 12 * HOUR,
  afternoon: (minutes) => minutes >= 12 * HOUR && minutes < 18 * HOUR,
  evening: (minutes) => minutes >= 15 * HOUR && minutes < 23 * HOUR,
  night: (minutes) => minutes >= 18 * HOUR || minutes < 6 * HOUR,
  day: (minutes) => minutes >= 5 * HOUR && minutes <= 19 * HOUR,
};

interface ClockRead {
  readonly used: readonly number[];
  readonly end: number;
  /** Every time of day it can be, in minutes. */
  readonly times: readonly number[];
  /** Said with am, pm, a part of the day or a word for "o'clock", so it is a time for sure. */
  readonly sure: boolean;
}

/** Every range of hours in the line. Takes the words it uses. */
export function readHours(line: Line): readonly HoursFound[] {
  const found: HoursFound[] = [];
  for (let at = 0; at < line.items.length; at += 1) {
    const hours =
      rangeAt(line, at) ?? openEndedAt(line, at) ?? partAt(line, at) ?? momentAt(line, at);
    if (!hours) continue;
    line.take(hours.used);
    found.push(hours);
  }
  return withPartShared(found);
}

/** "9 to 11 … in the morning": a part of the day elsewhere settles which 9 is meant. */
function withPartShared(found: readonly HoursFound[]): readonly HoursFound[] {
  const [open, part] = [...found].sort((a, b) => b.readings.length - a.readings.length);
  if (found.length !== 2 || !open || !part || open.readings.length < 2) return found;
  const [named] = part.readings;
  const inside = named && open.readings.filter(({ from }) => isWithin(from, named));
  return inside?.length === 1 ? [{ used: [...open.used, ...part.used], readings: inside }] : found;
}

function isWithin(minutes: number, { from, to }: Hours): boolean {
  return from < to ? minutes >= from && minutes < to : minutes >= from || minutes < to;
}

/** "9 to 5", "காலை 9 முதல் மாலை 5 வரை", "between 9 and 11 am". */
function rangeAt(line: Line, at: number): HoursFound | undefined {
  const between = line.link(at, "between", "pre");
  const lead = between || line.link(at, "from", "pre") || line.link(at, "in", "pre");
  const first = clockAt(line, lead ? line.after(at) : at);
  if (!first) return undefined;
  const joint = jointAfter(line, first, between) ?? bothAnd(line, first);
  const last = joint && clockAt(line, joint.next);
  if (!joint || !last) return undefined;
  if (!first.sure && !last.sure && looksLikeHouses(line, first, last)) return undefined;
  const used = [...(lead ? [at] : []), ...first.used, ...joint.used, ...last.used];
  const until = line.after(last.end);
  if (line.link(until, "until", "post") || line.link(until, "between", "post")) used.push(until);
  return { used, readings: rangesOf(first.times, last.times) };
}

function jointAfter(line: Line, first: ClockRead, between: boolean) {
  const next = line.after(first.end);
  const joins =
    line.link(next, "to", "pre") ||
    line.link(next, "until", "pre") ||
    line.link(next, "from", "post") ||
    line.mark(next) === "dash" ||
    (between && line.link(next, "and"));
  if (joins) return { used: [next], next: line.after(next) };
  return line.ends(first.end, "from") ? { used: [], next } : undefined;
}

/** "9 மணிக்கும் 11 மணிக்கும் இடையில்": each end has its own "and", and "between" stands last. */
function bothAnd(line: Line, first: ClockRead) {
  const next = line.after(first.end);
  const last = line.ends(first.end, "and") ? clockAt(line, next) : undefined;
  if (!last || !line.ends(last.end, "and")) return undefined;
  return line.link(line.after(last.end), "between", "post") ? { used: [], next } : undefined;
}

/** "Houses 5 to 9" and "5ஆம் வீடு முதல்" are places in the chart. */
function looksLikeHouses(line: Line, first: ClockRead, last: ClockRead): boolean {
  const start = first.used[0] ?? 0;
  const around = [line.before(start), line.after(first.end), line.after(last.end)];
  return (
    line.sense(line.before(line.before(start)), "piece") !== undefined ||
    around.some((at) => line.sense(at, "houseWord")) ||
    line.ends(first.end, "ordinal") ||
    line.ends(last.end, "in") ||
    line.ends(last.end, "ordinal")
  );
}

/** Only ranges of up to twelve hours. Past midnight only when nothing else fits. */
function rangesOf(starts: readonly number[], ends: readonly number[]): readonly Hours[] {
  const all = starts.flatMap((from) =>
    ends.map((to) => ({ from, to: to % DAY, length: (to - from + DAY) % DAY || DAY })),
  );
  const short = all.filter(({ length }) => length <= LONGEST);
  const sameDay = short.filter(({ from, length }) => from + length <= DAY);
  return (sameDay.length > 0 ? sameDay : short).map(({ from, to }) => ({ from: from % DAY, to }));
}

/** "After 9 am", "before noon", காலை 9 மணிக்கு மேல். */
function openEndedAt(line: Line, at: number): HoursFound | undefined {
  const before = line.link(at, "before", "pre") || line.link(at, "until", "pre");
  const after = line.link(at, "after", "pre") || line.link(at, "from", "pre");
  const lead = before || after;
  const clock = clockAt(line, lead ? line.after(at) : at);
  if (!clock?.sure) return undefined;
  const next = line.after(clock.end);
  const isBefore =
    before ||
    line.link(next, "before", "post") ||
    line.link(next, "until", "post") ||
    line.link(next, "within", "post") ||
    line.ends(clock.end, "within") ||
    line.ends(clock.end, "until");
  const isAfter =
    after ||
    line.link(next, "after", "post") ||
    line.link(next, "from", "post") ||
    line.ends(clock.end, "from");
  if (!isBefore && !isAfter) return undefined;
  // "From 9 am onwards" says it twice.
  const trailing = lead
    ? after && line.link(next, "from", "post")
    : line.link(next, "before", "post") ||
      line.link(next, "until", "post") ||
      line.link(next, "within", "post") ||
      line.link(next, "after", "post") ||
      line.link(next, "from", "post");
  return {
    used: [...(lead ? [at] : []), ...clock.used, ...(trailing ? [next] : [])],
    readings: clock.times.map((time) =>
      isBefore ? { from: 0, to: time % DAY } : { from: time % DAY, to: 0 },
    ),
  };
}

/** "In the morning", காலையில். */
function partAt(line: Line, at: number): HoursFound | undefined {
  const part = line.sense(at, "dayPart");
  if (!part || clockAt(line, at)) return undefined;
  const before = line.before(at);
  const lead = line.link(before, "in", "pre") ? [before] : [];
  return { used: [...lead, at], readings: [DAY_PARTS[part.part]] };
}

/** "At 10 am" is one moment. It is understood, but a board holds only a range. */
function momentAt(line: Line, at: number): HoursFound | undefined {
  const clock = clockAt(line, at);
  return clock?.sure ? { used: clock.used, readings: [] } : undefined;
}

/** "9", "9:30 am", "காலை 9 மணி", "9 in the morning", "noon". */
function clockAt(line: Line, at: number): ClockRead | undefined {
  const fixed = line.sense(at, "fixedTime");
  if (fixed) return { used: [at], end: at, times: [fixed.hour * HOUR], sure: true };
  // "12 noon" says it twice.
  const twelve = line.sense(at, "number")?.value === 12 && line.sense(line.after(at), "fixedTime");
  if (twelve) {
    const end = line.after(at);
    return { used: [at, end], end, times: [twelve.hour * HOUR], sure: true };
  }
  const part = line.sense(at, "dayPart");
  const timeAt = part ? line.after(at) : at;
  const time = timeOf(line, timeAt);
  if (!time) return undefined;
  const used = [...(part ? [at] : []), timeAt];
  let named: DayPart | undefined = part?.part;
  let half: "am" | "pm" | undefined;
  let sure = part !== undefined || line.sense(timeAt, "clock") !== undefined;
  let end = timeAt;
  for (let next = line.after(end); ; next = line.after(end)) {
    const word = line.sense(next, "clockWord");
    const meridiem = half || named ? undefined : line.sense(next, "meridiem");
    const later = half || named ? undefined : dayPartAfter(line, next);
    if (!word && !meridiem && !later) break;
    sure = true;
    half = meridiem?.half ?? half;
    named = later?.part ?? named;
    used.push(...(later?.used ?? [next]));
    end = later?.end ?? next;
  }
  const times = time.times.filter(
    (minutes) =>
      (half === undefined || minutes < 12 * HOUR === (half === "am")) &&
      (named === undefined || NAMED_WITH[named](minutes)),
  );
  return times.length > 0 ? { used, end, times, sure } : undefined;
}

function dayPartAfter(line: Line, at: number) {
  const inside = line.link(at, "in", "pre");
  const partAt = inside ? line.after(at) : at;
  const part = line.sense(partAt, "dayPart");
  return part && { part: part.part, used: inside ? [at, partAt] : [partAt], end: partAt };
}

/** A number up to 12 can be before or after noon. 12 itself is noon or midnight. */
function timeOf(line: Line, at: number): { readonly times: readonly number[] } | undefined {
  const clock = line.sense(at, "clock");
  const number = line.sense(at, "number");
  const hour = clock?.hour ?? number?.value;
  // 11ல் and 11th are a house or a date, not eleven o'clock.
  if (hour === undefined || hour > 24 || line.ends(at, "in") || line.ends(at, "ordinal")) {
    return undefined;
  }
  const minutes = (hour % 24) * HOUR + (clock?.minute ?? 0);
  if ((clock ?? number)?.clock24 || hour === 0) return { times: [minutes] };
  if (hour === 12) return { times: [minutes, minutes - 12 * HOUR] };
  return { times: [minutes, minutes + 12 * HOUR] };
}

/** `HH:MM`. */
export function clockText(minutes: number): string {
  const two = (value: number) => String(value).padStart(2, "0");
  return `${two(Math.floor(minutes / HOUR) % 24)}:${two(minutes % HOUR)}`;
}
