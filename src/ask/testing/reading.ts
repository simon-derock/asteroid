import type { Board, Placement } from "../../present/contract.ts";
import type { AskContext } from "../ask.ts";
import type { Asked } from "../result.ts";
import { ask, CONTEXT, CURRENT } from "./world.ts";

// Questions with the reading a person would give them, written in a short form:
//
//   pieces  "jupiter:h1 venus:h11"   houses from the Lagnam; "moon:Mesham"  a sign
//           "jupiter:h7<moon"        the 7th from the Moon; "@D9" after the piece  another chart
//           "~venus:h11" prefer, "!saturn:h8" not, "h1/5/9" any of these, " or " between lists
//   dates   "2027-01-01 2027-12-31"; hours "09:00 17:00", with " or " between two
//   not     words that must come back as not understood, in order
//   ask     what the user must be asked to choose
//
// A part that is left out must stay as it was on the board.

export interface Reading {
  readonly kind?: string;
  readonly pieces?: string;
  readonly dates?: string;
  readonly hours?: string;
  readonly place?: string;
  /** True for a shop opening, or the number of the owner's star. */
  readonly opening?: boolean | number;
  readonly not?: readonly string[];
  readonly ask?: readonly string[];
}

export type Question = readonly [text: string, reading: Reading];

const SIGNS =
  "Mesham Rishabam Mithunam Kadagam Simmam Kanni Thulam Viruchigam Dhanusu Magaram Kumbam Meenam";

/** What came out, in a form that can be compared. */
export function seen(text: string, context: AskContext = CONTEXT) {
  return shown(ask(text, context));
}

export function shown(asked: Asked) {
  if (asked.kind === "tooLong" || asked.kind === "empty" || asked.kind === "doctorFirst") {
    return { kind: asked.kind };
  }
  if (asked.kind === "notAnswered") return { kind: `${asked.kind} ${asked.why}` };
  const not = asked.notUnderstood.map(({ text }) => text);
  const about = asked.questions.map((question) => question.about);
  if (asked.kind === "nothingUnderstood") return { kind: asked.kind, not, ask: about };
  const [{ from, to, place }] = asked.boards;
  return {
    kind: asked.kind,
    pieces: [...new Set(asked.boards.map(({ placements }) => shownPieces(placements)))].sort(),
    dates: `${from} ${to}`,
    hours: [
      ...new Set(asked.boards.map(({ hours }) => (hours ? `${hours.from} ${hours.to}` : ""))),
    ],
    place: place.id,
    opening: asked.purpose === "opening" && (asked.ownerNakshatra ?? true),
    not,
    ask: about,
  };
}

/** What should come out. */
export function wanted(reading: Reading) {
  const { kind = "boards", not = [], ask: about = [], opening = false } = reading;
  if (kind === "nothingUnderstood") return { kind, not, ask: about };
  if (kind !== "boards") return { kind };
  const before = opening ? [""] : [shownPieces(CURRENT.placements)];
  return {
    kind,
    pieces: reading.pieces === undefined ? before : allBoards(reading.pieces),
    dates: reading.dates ?? `${CURRENT.from} ${CURRENT.to}`,
    hours: reading.hours?.split(" or ") ?? [""],
    place: reading.place ?? CURRENT.place.id,
    opening,
    not,
    ask: about,
  };
}

const shownPieces = (placements: readonly Placement[]): string =>
  placements
    .map(({ body, chart, sign, wish }) => shownPiece(`${body}@${chart}`, sign, wish))
    .sort()
    .join(" ");
const shownPiece = (square: string, sign: number, wish: string): string =>
  `${wish === "prefer" ? "~" : ""}${square}=${sign}`;

/**
 * Every board that fits the short form, found by trying all signs for all pieces. It shares no
 * code with `boards.ts`.
 */
function allBoards(pieces: string): readonly string[] {
  return [...new Set(pieces.split(" or ").flatMap(boardsOfList))].sort();
}

function boardsOfList(list: string): readonly string[] {
  const wishes = list.split(" ").filter(Boolean).map(parsed);
  const squares = [
    ...new Set(wishes.flatMap(({ square, start }) => [start, square].filter(Boolean))),
  ];
  const found: string[] = [];
  for (let number = 0; number < 12 ** squares.length; number += 1) {
    const signs = new Map(
      squares.map((square, at) => [square, (Math.floor(number / 12 ** at) % 12) + 1]),
    );
    const fits = wishes.every(({ square, start, not, places, isKetu, startIsKetu }) => {
      const at = turned(signs.get(square) ?? 0, isKetu ? 6 : 0);
      const first = start === "" ? 1 : turned(signs.get(start) ?? 0, startIsKetu ? 6 : 0);
      return places.some((place) => turned(first, place - 1) === at) !== not;
    });
    if (!fits) continue;
    const prefers = new Set(wishes.filter(({ prefer }) => prefer).map(({ square }) => square));
    found.push(
      [...signs]
        .map(([square, sign]) => shownPiece(square, sign, prefers.has(square) ? "prefer" : "must"))
        .sort()
        .join(" "),
    );
  }
  return found;
}

const turned = (sign: number, by: number): number => ((sign - 1 + by) % 12) + 1;

function parsed(wish: string) {
  const [, marks = "", piece = "", chart = "D1", where = ""] =
    /^([~!]*)([a-z]+)(?:@(D\d+))?:(.+)$/.exec(wish) ?? [];
  if (where === "") throw new Error(`not a reading: ${wish}`);
  const [named = "", from = "lagnam"] = where.split("<");
  const isHouse = /^h\d/.test(named);
  const names = SIGNS.split(" ");
  const places = isHouse
    ? named.slice(1).split("/").map(Number)
    : named.split("/").map((name) => names.indexOf(name) + 1);
  if (places.includes(0)) throw new Error(`not a sign: ${wish}`);
  const squareOf = (one: string) => `${one === "ketu" ? "rahu" : one}@${chart}`;
  return {
    square: squareOf(piece),
    isKetu: piece === "ketu",
    start: isHouse ? squareOf(from) : "",
    startIsKetu: from === "ketu",
    prefer: marks.includes("~"),
    not: marks.includes("!"),
    places,
  };
}

/** No word is lost: every board of a result has the same place and the same dates. */
export const shareOneRange = (boards: readonly Board[]): boolean =>
  new Set(boards.map(({ from, to, place }) => `${from} ${to} ${place.id}`)).size === 1;
