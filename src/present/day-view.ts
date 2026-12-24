import type {
  DatedTamilDay,
  DaysShown,
  Limb,
  LimbKind,
  LocalClock,
  NoSunrise,
  TamilDate,
} from "../panchangam/index.ts";
import type { UtcMs } from "../units/instant.ts";
import type { DayView, Language, LimbView, TimeQuestion } from "./contract.ts";
import { plainFact } from "./door.ts";
import { limbTerm } from "./limb-terms.ts";
import { readingAt, spanText, timeText } from "./local-time.ts";
import type { PracticalLimit, TamilDayName } from "./phrasebook.ts";
import { phrasesIn } from "./phrases.ts";
import { weekdayTerm } from "./terms.ts";

export interface DayInput {
  /** The moment to describe: a birth, or the sunrise of a chosen day. */
  readonly at: UtcMs;
  /** From `daysAt`, for the same moment. */
  readonly days: DaysShown;
  /** `limbsOfDay` for a day, or one of each from `panchangamAt` for a birth. */
  readonly limbs: { readonly [K in LimbKind]: readonly Limb<K>[] };
  /** From `chennaiDateIfDifferent`, for places outside India (PAN-011). */
  readonly inChennai?: TamilDate | null;
}

/** The first year whose clock records hold for every town of a zone. Source: SPEC.md, TIME-007. */
const CERTAIN_CLOCKS_FROM = 1970;
const MINUTE_MS = 60_000;

export function dayView(input: DayInput, clock: LocalClock, language: Language): DayView {
  const { at, days, limbs } = input;
  const phrases = phrasesIn(language);
  const now = readingAt(at, clock).date;
  const tamil = days.tamil.kind === "day" ? days.tamil : undefined;
  const { date, weekday } = tamil ? tamilDayName(tamil) : {};
  const time = (when: UtcMs) => timeText(when, now, clock, phrases);
  const views = (spans: readonly Limb[]) =>
    spans.map(
      (span): LimbView => ({
        name: limbTerm(span.limb, span.number)[language],
        span: spanText(span, at, clock, phrases),
        startUtc: span.start,
        endUtc: span.end,
      }),
    );
  return {
    kind: "day",
    calendarDate: phrases.date(now),
    calendarWeekday: weekdayTerm(days.calendarWeekday)[language],
    tamilDate: date ? phrases.tamilDate(date.month, date.day) : "",
    tamilWeekday: weekday ? weekdayTerm(weekday)[language] : "",
    daysDiffer: days.differ,
    sunrise: tamil ? time(tamil.sunrise) : "",
    sunset: tamil ? time(tamil.sunset) : "",
    tithi: views(limbs.tithi),
    nakshatra: views(limbs.nakshatra),
    yoga: views(limbs.yoga),
    karana: views(limbs.karana),
    facts: limitsOf(input, clock).map((limit) => plainFact(limit, language)),
  };
}

function limitsOf({ at, days, inChennai }: DayInput, clock: LocalClock): PracticalLimit[] {
  const { tamil, nearSunrise } = days;
  const limits: PracticalLimit[] = [];
  if (tamil.kind === "noSunrise") limits.push({ kind: "noSunrise" });
  if (nearSunrise && tamil.kind === "day" && nearSunrise.otherDay.kind === "day") {
    const both = [tamil, nearSunrise.otherDay].sort((a, b) => a.sunrise - b.sunrise);
    limits.push({
      kind: "nearSunrise",
      sunrise: readingAt(nearSunrise.sunrise, clock).minute,
      // The wider limit is used far from the equator (TIME-006). Both statements stay true.
      within: Math.abs(at - nearSunrise.sunrise) <= 5 * MINUTE_MS ? 5 : 12,
      days: both.map(tamilDayName) as [TamilDayName, TamilDayName],
    });
  }
  if (tamil.kind === "day" && tamil.date.kind === "tamilDate") {
    for (const { month, couldBegin } of tamil.date.closeStarts) {
      limits.push({ kind: "monthNearSunset", month, couldBegin });
    }
  }
  if (inChennai) limits.push({ kind: "dateInChennai", ...monthAndDay(inChennai) });
  if (readingAt(at, clock).date.year < CERTAIN_CLOCKS_FROM) limits.push({ kind: "oldZoneRecords" });
  return limits;
}

export function tamilDayName({ vaaram, date }: DatedTamilDay): TamilDayName {
  return date.kind === "tamilDate"
    ? { weekday: vaaram, date: monthAndDay(date) }
    : { weekday: vaaram };
}

const monthAndDay = ({ month, day }: Exclude<TamilDate, NoSunrise>) => ({ month, day });

/**
 * Asks which instant a time means (TIME-002). `minute` counts from midnight on the clock. The ids
 * of the choices are the field names of `InstantMatch` in `src/units`.
 */
export function timeQuestion(
  kind: "repeated" | "skipped",
  minute: number,
  language: Language,
): TimeQuestion {
  const phrases = phrasesIn(language);
  const time = phrases.clock(minute);
  return kind === "repeated"
    ? {
        kind: "timeQuestion",
        text: phrases.repeatedTime(time),
        choices: [
          { id: "first", label: phrases.firstOfTwo(time) },
          { id: "second", label: phrases.secondOfTwo(time) },
        ],
      }
    : {
        kind: "timeQuestion",
        text: phrases.skippedTime(time),
        choices: [
          { id: "withOldOffset", label: phrases.clockNotYetMoved(time) },
          { id: "withNewOffset", label: phrases.clockAlreadyMoved(time) },
        ],
      };
}
