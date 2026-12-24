import type { Body, Sky } from "../ephemeris/sky.ts";
import { NAKSHATRA_MAS, nakshatraOf, wrapMas } from "../units/angle.ts";
import { type Interval, interval, type UtcMs, utcMs } from "../units/instant.ts";

/** `dasaYear.v1`. OPEN-2 may change it, so every function takes the year from its argument. */
export const DASA_YEAR_DAYS = 365.25;

export const DASA_LEVELS = ["dasa", "bukthi", "antharam", "sookshmam"] as const;
export type DasaLevel = (typeof DASA_LEVELS)[number];

// The lords in order from Ashwini, with their years. The order repeats every nine nakshatras.
// The usual Vimshottari table; the verse numbers await the astrologer (OPEN-1).
const LORDS = [
  ["ketu", 7],
  ["venus", 20],
  ["sun", 6],
  ["moon", 10],
  ["mars", 7],
  ["rahu", 18],
  ["jupiter", 16],
  ["saturn", 19],
  ["mercury", 17],
] as const satisfies readonly (readonly [Body, number])[];
const CYCLE_YEARS = 120;

// Every border of every level falls on a whole step when a year has 120³ of them, because each
// level divides by 120. A border shared by a period and its parts is therefore the same whole
// number, and one function turns it into an instant, so rounding cannot open a gap.
const STEPS_PER_YEAR = CYCLE_YEARS ** 3;
const DAY_MS = 86_400_000;

/** Where a person stands in the 120-year cycle. Plain data. */
export interface Vimshottari {
  readonly birth: UtcMs;
  readonly yearDays: number;
  /** Position of the first lord in the order of lords, from 0 to 8. */
  readonly firstLord: number;
  /** Steps of the first dasa that had passed at birth. */
  readonly stepsBeforeBirth: number;
}

export interface DasaPeriod {
  readonly level: DasaLevel;
  /** One lord for each level down to this one. The last is this period's own. */
  readonly lords: readonly Body[];
  /** The first dasa and its first parts can start before birth. */
  readonly span: Interval;
  /** Exact borders in steps since the first dasa began. */
  readonly startStep: number;
  readonly endStep: number;
}

export type CurrentPeriods =
  | {
      readonly kind: "running";
      readonly periods: readonly [
        dasa: DasaPeriod,
        bukthi: DasaPeriod,
        antharam: DasaPeriod,
        sookshmam: DasaPeriod,
      ];
    }
  | { readonly kind: "beforeBirth" };

/** Finds the starting point from the Moon's exact place in its nakshatra at birth. */
export function vimshottari(sky: Sky, birth: UtcMs, yearDays = DASA_YEAR_DAYS): Vimshottari {
  if (!(yearDays > 0 && yearDays < Number.POSITIVE_INFINITY)) {
    throw new RangeError(`not a year length: ${yearDays}`);
  }
  const moon = sky.exactSiderealLongitude("moon", birth);
  const firstLord = (nakshatraOf(wrapMas(moon)) - 1) % LORDS.length;
  const firstSteps = lordAt(firstLord)[1] * STEPS_PER_YEAR;
  const stepsBeforeBirth = ((moon % NAKSHATRA_MAS) * firstSteps) / NAKSHATRA_MAS;
  return { birth, yearDays, firstLord, stepsBeforeBirth };
}

/** The nine dasas of one cycle, beginning with the one that was running at birth. */
export function dasas(cycle: Vimshottari): readonly DasaPeriod[] {
  return nineParts(cycle, "dasa", [], cycle.firstLord, 0, STEPS_PER_YEAR);
}

/** The nine parts of a dasa, bukthi or antharam. The first belongs to the period's own lord. */
export function subPeriods(cycle: Vimshottari, period: DasaPeriod): readonly DasaPeriod[] {
  const level = DASA_LEVELS[DASA_LEVELS.indexOf(period.level) + 1];
  if (!level) throw new RangeError("a sookshmam is not divided further");
  const first = LORDS.findIndex(([lord]) => lord === period.lords.at(-1));
  const stepsPerYear = (period.endStep - period.startStep) / CYCLE_YEARS;
  return nineParts(cycle, level, period.lords, first, period.startStep, stepsPerYear);
}

/** The dasa, bukthi, antharam and sookshmam running at an instant. */
export function currentPeriods(cycle: Vimshottari, at: UtcMs): CurrentPeriods {
  if (at < cycle.birth) return { kind: "beforeBirth" };
  const running = (periods: readonly DasaPeriod[]): DasaPeriod | undefined =>
    periods.find(({ span }) => at < span.end);

  // After nine dasas the order starts again.
  let dasa: DasaPeriod | undefined;
  for (let start = 0; !dasa; start += CYCLE_YEARS * STEPS_PER_YEAR) {
    dasa = running(nineParts(cycle, "dasa", [], cycle.firstLord, start, STEPS_PER_YEAR));
  }
  const bukthi = running(subPeriods(cycle, dasa));
  const antharam = bukthi && running(subPeriods(cycle, bukthi));
  const sookshmam = antharam && running(subPeriods(cycle, antharam));
  if (!sookshmam) throw new Error("the parts of a period do not fill it");
  return { kind: "running", periods: [dasa, bukthi, antharam, sookshmam] };
}

function nineParts(
  cycle: Vimshottari,
  level: DasaLevel,
  parents: readonly Body[],
  firstLord: number,
  firstStep: number,
  stepsPerYear: number,
): readonly DasaPeriod[] {
  let startStep = firstStep;
  return LORDS.map((_, i) => {
    const [lord, years] = lordAt(firstLord + i);
    const endStep = startStep + years * stepsPerYear;
    const span = interval(instantOf(cycle, startStep), instantOf(cycle, endStep));
    const period = { level, lords: [...parents, lord], span, startStep, endStep };
    startStep = endStep;
    return period;
  });
}

/** The first whole millisecond at or after a step. The only place where a border is rounded. */
function instantOf(cycle: Vimshottari, step: number): UtcMs {
  const stepMs = (cycle.yearDays * DAY_MS) / STEPS_PER_YEAR;
  return utcMs(cycle.birth + Math.ceil((step - cycle.stepsBeforeBirth) * stepMs));
}

/** The planet that rules a nakshatra, counted from Ashwini as 1. */
export function nakshatraLord(nakshatra: number): Body {
  return lordAt(nakshatra - 1)[0];
}

function lordAt(position: number): (typeof LORDS)[number] {
  const lord = LORDS[position % LORDS.length];
  if (!lord) throw new RangeError(`not a position in the order of lords: ${position}`);
  return lord;
}
