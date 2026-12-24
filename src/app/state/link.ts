import type { BoardChart, SignNumber, Wish } from "../../present/contract.ts";
import type { Arrangement, Piece } from "./arrangement.ts";

// A board in a link holds the arrangement and nothing else (BOARD-010): no dates, no place and
// no birth details can be written, because this format has no room for them.
//
// "1.jua04m.moa02p" is Jupiter in D1 Kadagam as a must and the Moon in D1 Rishabam preferred.
// Boards of which any may fit are joined by "~", such as "1.jua04m~jua05m".

const VERSION = "1";
const MOST_BOARDS = 144;
const PIECE: Readonly<Record<Piece, string>> = {
  sun: "su",
  moon: "mo",
  mars: "ma",
  mercury: "me",
  jupiter: "ju",
  venus: "ve",
  saturn: "sa",
  rahu: "ra",
  lagnam: "la",
};
const CHART: Readonly<Record<BoardChart, string>> = { D1: "a", D9: "b", D10: "c" };
const WISH: Readonly<Record<Wish, string>> = { must: "m", prefer: "p" };

export function toLink(boards: readonly Arrangement[]): string {
  const written = boards.map((board) =>
    board
      .map((p) => PIECE[p.body] + CHART[p.chart] + String(p.sign).padStart(2, "0") + WISH[p.wish])
      .join("."),
  );
  return `${VERSION}.${written.join("~")}`;
}

/** Undefined when the text is not a board, so a damaged link is never half read. */
export function fromLink(text: string): readonly Arrangement[] | undefined {
  if (!text.startsWith(`${VERSION}.`)) return undefined;
  const written = text.slice(VERSION.length + 1).split("~");
  if (written.length > MOST_BOARDS) return undefined;
  const boards: Arrangement[] = [];
  for (const one of written) {
    const board = readBoard(one);
    if (!board) return undefined;
    boards.push(board);
  }
  return boards;
}

function readBoard(text: string): Arrangement | undefined {
  const found: Arrangement[number][] = [];
  for (const part of text ? text.split(".") : []) {
    const body = keyOf(PIECE, part.slice(0, 2));
    const chart = keyOf(CHART, part.slice(2, 3));
    const number = part.slice(3, 5);
    const wish = keyOf(WISH, part.slice(5));
    if (!body || !chart || !wish || !/^(0[1-9]|1[0-2])$/.test(number)) return undefined;
    if (found.some((p) => p.body === body && p.chart === chart)) return undefined;
    found.push({ body, chart, sign: Number(number) as SignNumber, wish });
  }
  return found;
}

function keyOf<K extends string>(codes: Readonly<Record<K, string>>, code: string): K | undefined {
  return (Object.keys(codes) as K[]).find((key) => codes[key] === code);
}
