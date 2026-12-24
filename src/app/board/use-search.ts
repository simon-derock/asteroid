import { useCallback, useEffect, useState } from "react";
import type {
  Board,
  PlainFact,
  SearchEvent,
  SquaresView,
  Suggestion,
  WindowView,
} from "../../present/contract.ts";
import { PIECES, type Piece } from "../state/arrangement.ts";
import type { Purpose } from "../state/look.ts";
import { useUi } from "../ui.tsx";

export interface Found {
  readonly windows: readonly WindowView[];
  readonly state: "idle" | "searching" | "finished" | "failed";
  /** From 0 to 1. */
  readonly done: number;
  readonly suggestions: readonly Suggestion[];
  /** About the whole result, also when it is empty. */
  readonly facts: readonly PlainFact[];
}

const NOTHING: Found = { windows: [], state: "idle", done: 0, suggestions: [], facts: [] };
/** Lets a drag or a quick second tap settle before the old search is thrown away. */
const SETTLE_MS = 80;

/**
 * Searches again whenever the boards change, and shows windows as they are found (SOLVE-009).
 * A time fits when it fits any of the boards. Without a board nothing is searched.
 */
export function useSearch(boards: readonly Board[], purpose: Purpose): Found & { again(): void } {
  const { engine, language } = useUi();
  const [found, setFound] = useState<Found>(NOTHING);
  const [attempt, setAttempt] = useState(0);
  const key = JSON.stringify([boards, purpose, language, attempt]);

  // `key` stands for the boards and the purpose.
  useEffect(() => {
    const [first] = boards;
    if (!first) {
      setFound(NOTHING);
      return;
    }
    const control = new AbortController();
    const windows: WindowView[] = [];
    let latest: Found = { ...NOTHING, state: "searching" };
    let frame = 0;
    // Many windows can arrive between two frames, so the screen is redrawn once a frame.
    const show = (next: Partial<Found>): void => {
      latest = { ...latest, ...next };
      frame ||= requestAnimationFrame(() => {
        frame = 0;
        setFound({ ...latest, windows: [...windows] });
      });
    };
    const run = async (): Promise<void> => {
      const events: AsyncIterable<SearchEvent> =
        purpose.kind === "opening" && purpose.nakshatra !== undefined
          ? engine.openingTimes(boards, { nakshatra: purpose.nakshatra }, control.signal)
          : engine.search(boards, control.signal);
      try {
        for await (const event of events) {
          if (control.signal.aborted) return;
          if (event.kind === "window") {
            windows.push(event.window);
            show({});
          } else if (event.kind === "progress") show({ done: event.done });
          else {
            const { suggestions, facts = [] } = event;
            show({ state: "finished", done: 1, suggestions, facts });
          }
        }
      } catch {
        if (!control.signal.aborted) show({ state: "failed" });
      }
    };
    setFound(latest);
    const timer = setTimeout(run, SETTLE_MS);
    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(frame);
      control.abort();
    };
  }, [key, engine]);

  const again = useCallback(() => setAttempt((n) => n + 1), []);
  return { ...found, again };
}

export type Squares = Readonly<Partial<Record<Piece, SquaresView>>>;

/**
 * What every piece can do on this board. All pieces are asked in advance, so the squares light up
 * at once when one is picked up (BOARD-002) and the tray knows which ones are locked (BOARD-005).
 */
export function useSquares(board: Board): Squares {
  const { engine, language } = useUi();
  const key = `${language} ${JSON.stringify(board)}`;
  const [known, setKnown] = useState<{ key: string; squares: Squares }>({ key, squares: {} });

  // `key` stands for the board.
  useEffect(() => {
    let current = true;
    for (const piece of PIECES) {
      engine.squares(board, piece).then(
        (view) => {
          if (!current) return;
          setKnown((old) => ({
            key,
            squares: { ...(old.key === key ? old.squares : {}), [piece]: view },
          }));
        },
        () => undefined,
      );
    }
    return () => {
      current = false;
    };
  }, [key, engine]);

  return known.key === key ? known.squares : {};
}
