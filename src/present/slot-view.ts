import type { DatedTamilDay, Limb, LocalClock } from "../panchangam/index.ts";
import type { Sign } from "../units/angle.ts";
import type { Interval } from "../units/instant.ts";
import type { Language, Placement, PlainFact, SlotPart, SlotView } from "./contract.ts";
import { tamilDayName } from "./day-view.ts";
import { type Finding, letThrough, plainFact } from "./door.ts";
import { limbTerm } from "./limb-terms.ts";
import { lengthText, readingAt, timeText } from "./local-time.ts";
import type { PracticalLimit } from "./phrasebook.ts";
import { phrasesIn } from "./phrases.ts";
import { isoDate } from "./search-view.ts";
import { signTerm, weekdayTerm } from "./terms.ts";

/** Something with the time it lasts, which may reach outside the slot. */
export interface Lasting<T> extends Interval {
  readonly value: T;
}

/** A fixed time and all that was found in it, in order of time. */
export interface JudgedSlot extends Interval {
  readonly tamilDays: readonly Lasting<DatedTamilDay>[];
  readonly lagnam: readonly Lasting<Sign>[];
  readonly nakshatra: readonly Limb<"nakshatra">[];
  readonly tithi: readonly Limb<"tithi">[];
  /** Only where the piece stands in its square. */
  readonly pieces: readonly Lasting<Placement>[];
  /** Everything the rules found. Only strengths leave (POS-001). */
  readonly findings: readonly Lasting<Finding>[];
  readonly limits: readonly PracticalLimit[];
  /** What the panchangam of its days has to say. */
  readonly dayFacts: readonly PlainFact[];
}

export function slotView(slot: JudgedSlot, clock: LocalClock, language: Language): SlotView {
  const phrases = phrasesIn(language);
  const { date, minute, weekday } = readingAt(slot.start, clock);
  const time = (at: Interval["start"]) => timeText(at, date, clock, phrases);

  const spanOf = ({ start, end }: Interval): string => {
    if (start <= slot.start && end >= slot.end) return phrases.allTheTime();
    if (start <= slot.start) return phrases.until(time(end));
    return end >= slot.end ? phrases.since(time(start)) : phrases.fromTo(time(start), time(end));
  };
  const parts = <T extends Interval>(list: readonly T[], name: (one: T) => string): SlotPart[] =>
    list.map((one) => ({ name: name(one), span: spanOf(one) }));

  const facts = [...slot.limits.map((limit) => plainFact(limit, language)), ...slot.dayFacts];
  return {
    day: phrases.weekdayAndDate(weekday, phrases.date(date)),
    date: isoDate(date),
    start: phrases.clock(minute),
    end: time(slot.end),
    length: lengthText(slot, clock, phrases),
    tamilDays: parts(slot.tamilDays, ({ value }) => {
      const day = tamilDayName(value);
      const name = weekdayTerm(day.weekday)[language];
      return day.date ? `${name}, ${phrases.tamilDate(day.date.month, day.date.day)}` : name;
    }),
    lagnam: parts(slot.lagnam, ({ value }) => signTerm(value)[language]),
    nakshatra: parts(slot.nakshatra, (limb) => limbTerm("nakshatra", limb.number)[language]),
    tithi: parts(slot.tithi, (limb) => limbTerm("tithi", limb.number)[language]),
    pieces: parts(slot.pieces, ({ value }) => phrases.placed(value.body, value.chart, value.sign)),
    highlights: slot.findings.flatMap((one) =>
      letThrough([one.value], language).highlights.map((highlight) => ({
        ...highlight,
        span: spanOf(one),
      })),
    ),
    // Two days of one slot can say the same.
    facts: facts.filter(({ id }, index) => facts.findIndex((one) => one.id === id) === index),
  };
}
