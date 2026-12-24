import type { Chart, DivisionalChart, Placement, Stay, Vimshottari } from "../chart/index.ts";
import {
  currentPeriods,
  DASA_LEVELS,
  type DasaPeriod,
  dasas,
  nakshatraLord,
  subPeriods,
} from "../chart/index.ts";
import { BODIES, type Body } from "../ephemeris/sky.ts";
import type { LocalClock } from "../panchangam/index.ts";
import { DEGREE_MAS, type Sign } from "../units/angle.ts";
import type { UtcMs } from "../units/instant.ts";
import { mapped, nth } from "./bilingual.ts";
import type {
  ChartView,
  DasaView,
  DayView,
  Language,
  PieceView,
  PlainFact,
  SignNumber,
  ViewChart,
} from "./contract.ts";
import { type Finding, letThrough, plainFact } from "./door.ts";
import { readingAt, timeText } from "./local-time.ts";
import { phrasesIn } from "./phrases.ts";
import { PIECES, type PieceId } from "./terms.ts";

/** How long a piece keeps its sign in a chart (CHART-004). */
export interface Hold {
  readonly piece: PieceId;
  readonly chart: ViewChart;
  readonly stay: Stay;
}

export interface ChartInput {
  readonly at: UtcMs;
  readonly day: DayView;
  /** D1 with degrees and nakshatras. */
  readonly rasi: Chart;
  readonly charts: Readonly<Record<Exclude<ViewChart, "D1">, DivisionalChart>>;
  readonly holds: readonly Hold[];
  readonly dasa: Vimshottari;
  /** Today, for the period that is running. */
  readonly now: UtcMs;
  readonly findings: readonly Finding[];
}

/** How far one minute of birth time can move a dasa date. Source: SPEC.md, CHART-005. */
const DASA_DAYS_FOR_ONE_MINUTE = 6;

export function chartView(input: ChartInput, clock: LocalClock, language: Language): ChartView {
  const { rasi } = input;
  const { highlights, facts } = letThrough(input.findings, language);
  const divided = mapped(input.charts, (chart) =>
    piecesOf<{ readonly sign: Sign }>(chart).map(([piece, { sign }]) =>
      pieceView(piece, sign, undefined, language),
    ),
  );
  const limits = [
    ...(rasi.kind === "polar" ? [{ kind: "noLagnam" } as const] : []),
    { kind: "d60Lagnam" } as const,
    { kind: "dasaDates", days: DASA_DAYS_FOR_ONE_MINUTE } as const,
  ];
  return {
    kind: "chart",
    charts: {
      ...divided,
      D1: piecesOf<Placement>(rasi).map(([piece, placement]) =>
        pieceView(piece, placement.sign, placement, language),
      ),
    },
    day: input.day,
    holds: input.holds.map((hold) => holdFact(hold, input.at, clock, language)),
    highlights,
    dasa: dasaViews(input.dasa, input.now, clock, language),
    facts: [...facts, ...limits.map((limit) => plainFact(limit, language))],
  };
}

/** The Lagnam, if there is one, and then the nine bodies. */
function piecesOf<T>(
  chart:
    | { readonly kind: "rising"; readonly lagnam: T; readonly bodies: Readonly<Record<Body, T>> }
    | { readonly kind: "polar"; readonly bodies: Readonly<Record<Body, T>> },
): readonly (readonly [PieceId, T])[] {
  const bodies = BODIES.map((body) => [body, chart.bodies[body]] as const);
  return chart.kind === "rising" ? [["lagnam", chart.lagnam], ...bodies] : bodies;
}

function pieceView(
  piece: PieceId,
  sign: Sign,
  placement: Placement | undefined,
  language: Language,
): PieceView {
  const phrases = phrasesIn(language);
  return {
    body: piece,
    name: PIECES[piece][language],
    shortName: PIECES[piece].short[language],
    sign: sign as SignNumber,
    degree: placement ? degreeText(placement.intoSign) : "",
    nakshatra: placement ? phrases.nakshatraAndPada(placement.nakshatra, placement.pada) : "",
    starLord: placement ? PIECES[nakshatraLord(placement.nakshatra)][language] : "",
  };
}

/** `14°42′`. Cut to the minute, so 29°59′59″ never reads as the next sign. */
function degreeText(intoSign: number): string {
  const minutes = Math.floor(intoSign / (DEGREE_MAS / 60));
  return `${Math.floor(minutes / 60)}°${String(minutes % 60).padStart(2, "0")}′`;
}

function holdFact(hold: Hold, at: UtcMs, clock: LocalClock, language: Language): PlainFact {
  const { piece, chart, stay } = hold;
  const phrases = phrasesIn(language);
  const reader = readingAt(at, clock).date;
  const text = (edge: UtcMs) => timeText(edge, reader, clock, phrases);
  // Where the planet data ends, nobody knows whether the sign changes there.
  const from = stay.from.kind === "changes" ? text(stay.from.at) : undefined;
  const until = text(stay.until.at);
  const span = from === undefined ? phrases.until(until) : phrases.fromTo(from, until);
  return { id: `holds.${chart}.${piece}`, text: phrases.holds(piece, chart, span) };
}

/**
 * Three levels in full. The fourth is given inside the bukthi that is running: all of it would be
 * 6,561 more periods.
 */
export function dasaViews(
  cycle: Vimshottari,
  now: UtcMs,
  clock: LocalClock,
  language: Language,
): readonly DasaView[] {
  const running = currentPeriods(cycle, now);
  const current = running.kind === "running" ? running.periods : [];
  const day = (at: UtcMs) => phrasesIn(language).date(readingAt(at, clock).date);
  const view = (period: DasaPeriod, insideCurrent: boolean): DasaView => {
    const depth = DASA_LEVELS.indexOf(period.level);
    const isCurrent = insideCurrent && current[depth]?.startStep === period.startStep;
    const opened = depth < 2 || (depth === 2 && insideCurrent);
    return {
      level: (depth + 1) as DasaView["level"],
      lord: PIECES[nth(period.lords, depth + 1, "lord")][language],
      start: day(period.span.start),
      end: day(period.span.end),
      current: isCurrent,
      parts: opened ? subPeriods(cycle, period).map((part) => view(part, isCurrent)) : [],
    };
  };
  return dasas(cycle).map((period) => view(period, true));
}
