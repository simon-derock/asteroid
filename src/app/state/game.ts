import type { AskBoards, Board } from "../../present/contract.ts";
import type { Arrangement } from "./arrangement.ts";
import { boardOf, type Look, type Purpose } from "./look.ts";

/** Everything on the board screen that is worth keeping when the user looks at another screen. */
export interface Game {
  /** One, or several of which any may fit. Never empty. */
  readonly boards: readonly Arrangement[];
  /** The one that is drawn and can be changed. */
  readonly shown: number;
  readonly look: Look;
  /** A question filled the board, and the user has not yet said to search (ASK-001). */
  readonly waiting: boolean;
}

export function arrangementOf(game: Game): Arrangement {
  return game.boards[game.shown] ?? [];
}

/** Changes the arrangement that is drawn and leaves the others alone. */
export function withArrangement(game: Game, arrangement: Arrangement): Game {
  return { ...game, boards: game.boards.with(game.shown, arrangement) };
}

/** Takes over boards from the engine, together with their dates, hours and place. */
/** What a question put on the board, and what it wants to know (ASK-001). It waits for a check. */
export function withQuestion(game: Game, asked: AskBoards): Game {
  const filled = withBoards(game, asked.boards, true);
  const before = game.look.purpose;
  const star = asked.ownerNakshatra ?? (before.kind === "opening" ? before.nakshatra : 1);
  const purpose: Purpose =
    asked.purpose === undefined
      ? before
      : asked.purpose === "opening"
        ? { kind: "opening", nakshatra: star }
        : { kind: "any" };
  return { ...filled, look: { ...filled.look, purpose } };
}

/** An opening needs the owner's nakshatra, and nobody has given it yet. */
export function lacksStar(game: Game, asked: AskBoards): boolean {
  const known = asked.ownerNakshatra !== undefined || game.look.purpose.kind === "opening";
  return asked.purpose === "opening" && !known;
}

export function withBoards(game: Game, boards: readonly Board[], waiting: boolean): Game {
  const [first] = boards;
  if (!first) return game;
  const { hours: _, ...look } = game.look;
  const same = first.from === look.from && first.to === look.to;
  return {
    boards: boards.map((board) => board.placements),
    shown: 0,
    waiting,
    look: {
      ...look,
      place: first.place,
      from: first.from,
      to: first.to,
      span: same ? look.span : "own",
      ...(first.hours ? { hours: first.hours } : {}),
    },
  };
}

/**
 * What to search for. An empty board fits every moment, so it is not searched, unless the user
 * looks for a day to open a shop: that needs no planet on the board.
 */
export function searchOf(game: Game): readonly Board[] {
  if (game.waiting) return [];
  if (game.look.purpose.kind === "opening") return [boardOf(arrangementOf(game), game.look)];
  const filled = game.boards.filter((board) => board.length > 0);
  return filled.length === game.boards.length ? filled.map((b) => boardOf(b, game.look)) : [];
}
