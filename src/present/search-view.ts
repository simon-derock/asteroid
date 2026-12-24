import type { LocalClock } from "../panchangam/index.ts";
import type { Sign } from "../units/angle.ts";
import type { Interval } from "../units/instant.ts";
import { mapped } from "./bilingual.ts";
import type {
  Board,
  BoardChart,
  Language,
  Placement,
  SignNumber,
  SquaresView,
  SquareView,
  Suggestion,
  WindowView,
} from "./contract.ts";
import { type Finding, letThrough } from "./door.ts";
import { lengthText, readingAt, timeText } from "./local-time.ts";
import type { BoardChange, CalendarDate, SquareReason } from "./phrasebook.ts";
import { phrasesIn } from "./phrases.ts";

/** A window the engine judged. Those that do not fit stay behind the door (POS-008). */
export interface JudgedWindow extends Interval {
  readonly id: string;
  readonly fits: boolean;
  readonly findings: readonly Finding[];
}

export function goodWindows(
  windows: readonly JudgedWindow[],
  clock: LocalClock,
  language: Language,
): readonly WindowView[] {
  return windows
    .filter(({ fits }) => fits === true)
    .map((window) => windowView(window, clock, language));
}

/** `YYYY-MM-DD` */
export const isoDate = ({ year, month, day }: CalendarDate): string =>
  [year, two(month), two(day)].join("-");

const two = (value: number): string => String(value).padStart(2, "0");

function windowView(window: JudgedWindow, clock: LocalClock, language: Language): WindowView {
  const phrases = phrasesIn(language);
  const { date, minute, weekday } = readingAt(window.start, clock);
  return {
    id: window.id,
    startUtc: window.start,
    endUtc: window.end,
    start: phrases.clock(minute),
    end: timeText(window.end, date, clock, phrases),
    length: lengthText(window, clock, phrases),
    date: isoDate(date),
    day: phrases.weekdayAndDate(weekday, phrases.date(date)),
    ...letThrough(window.findings, language),
  };
}

/** The squares for one piece. `Squares` of `src/solver` fits. */
export interface JudgedSquares {
  readonly locked: boolean;
  readonly charts: Readonly<
    Record<
      BoardChart,
      readonly {
        readonly sign: Sign;
        readonly windows: number;
        readonly blocked?: SquareReason | undefined;
      }[]
    >
  >;
}

/** Only a square without a match explains itself (BOARD-003). */
export function squaresView(
  body: Placement["body"],
  { locked, charts }: JudgedSquares,
  language: Language,
): SquaresView {
  const { whyUnavailable } = phrasesIn(language);
  const squares = mapped(charts, (list, chart) =>
    list.map(({ sign, windows, blocked }): SquareView => {
      const view = { sign: sign as SignNumber, matches: windows };
      if (windows > 0 || blocked === undefined) return view;
      return { ...view, why: whyUnavailable({ body, chart, sign }, blocked) };
    }),
  );
  return { locked, squares };
}

/** The fewest "must" pieces in the way of a match. `NearMiss` of `src/solver` fits. */
export interface BoardMiss {
  /** Which of the boards. */
  readonly board: number;
  /** Positions among the "must" pieces of that board, in the order of its placements. */
  readonly relax: readonly number[];
  /** How many windows there are without them. */
  readonly windows: number;
  readonly changes: readonly {
    readonly to: readonly { readonly kind: string; readonly signs?: readonly Sign[] }[];
    readonly windows: number;
  }[];
}

/**
 * Small changes to a board that has no match (SOLVE-006): first each move that gives times, most
 * times first, and then making the same pieces a preference only.
 */
export function suggestions(
  boards: readonly Board[],
  misses: readonly BoardMiss[],
  language: Language,
): readonly Suggestion[] {
  const moves: Suggestion[] = [];
  const relaxed: Suggestion[] = [];
  for (const miss of misses) {
    const board = boards[miss.board];
    const must = board?.placements.filter(({ wish }) => wish === "must") ?? [];
    const inTheWay = miss.relax.flatMap((position) => must[position] ?? []);
    // A condition that is not a piece, such as a rule for an opening, cannot be moved on a board.
    if (board === undefined || inTheWay.length < miss.relax.length) continue;
    const suggest = (to: readonly Placement[], matches: number): Suggestion => ({
      id: [
        miss.board,
        ...to.map(({ body, chart, sign, wish }) => body + chart + sign + wish),
      ].join(),
      text: phrasesIn(language).suggestion(to.map(changeTo), matches),
      matches,
      board: {
        ...board,
        placements: board.placements.map((one) => to[inTheWay.indexOf(one)] ?? one),
      },
    });
    for (const { to, windows } of miss.changes) {
      const moved = inTheWay.flatMap((placement, index): Placement[] => {
        const sign = to[index]?.signs?.[0];
        return sign === undefined ? [] : [{ ...placement, sign: sign as SignNumber }];
      });
      if (moved.length === inTheWay.length) moves.push(suggest(moved, windows));
    }
    relaxed.push(
      suggest(
        inTheWay.map((placement) => ({ ...placement, wish: "prefer" })),
        miss.windows,
      ),
    );
  }
  const mostFirst = (a: Suggestion, b: Suggestion) => b.matches - a.matches;
  return [...moves.sort(mostFirst), ...relaxed.sort(mostFirst)];
}

const changeTo = ({ body, chart, sign, wish }: Placement): BoardChange =>
  wish === "prefer"
    ? { kind: "makePrefer", piece: body, chart }
    : { kind: "move", piece: body, chart, to: sign };

/** What was read from a question, for `AskView.understood` (ASK-001). */
export function placementText(placement: Placement, language: Language): string {
  const { body, chart, sign, wish } = placement;
  return phrasesIn(language).placement(body, chart, sign, wish);
}
