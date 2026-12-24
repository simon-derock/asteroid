import { describe, expect, it } from "vitest";
import type { AskBoards, Board, PlaceChoice, Placement } from "../../present/contract.ts";
import {
  arrangementOf,
  type Game,
  lacksStar,
  searchOf,
  withArrangement,
  withBoards,
  withQuestion,
} from "./game.ts";
import { boardOf } from "./look.ts";

const place: PlaceChoice = {
  id: "1",
  name: "Invented",
  detail: "",
  latitude: 10,
  longitude: 78,
  zone: "Asia/Kolkata",
};
const jupiter: Placement = { body: "jupiter", chart: "D1", sign: 4, wish: "must" };
const venus: Placement = { body: "venus", chart: "D1", sign: 12, wish: "must" };
const empty: Game = {
  boards: [[]],
  shown: 0,
  waiting: false,
  look: {
    place,
    span: "year",
    from: "2027-01-01",
    to: "2027-12-31",
    purpose: { kind: "any" },
  },
};

describe("game", () => {
  it("BOARD-001 does not search while the board is empty", () => {
    expect(searchOf(empty)).toEqual([]);
    const placed = withArrangement(empty, [jupiter]);
    expect(searchOf(placed)).toEqual([boardOf([jupiter], empty.look)]);
  });

  it("MUH-001 looks for a day to open a shop without any planet on the board", () => {
    const opening: Game = {
      ...empty,
      look: { ...empty.look, purpose: { kind: "opening", nakshatra: 4 } },
    };
    expect(searchOf(opening)).toHaveLength(1);
  });

  it("ASK-001 fills the board from a question and waits for the user before searching", () => {
    const base = boardOf([jupiter], empty.look);
    const asked: Board = { ...base, from: "2028-01-01", hours: { from: "22:00", to: "04:00" } };
    const filled = withBoards(empty, [asked], true);
    expect(arrangementOf(filled)).toEqual([jupiter]);
    expect(filled.look).toMatchObject({ span: "own", from: "2028-01-01", hours: asked.hours });
    expect(searchOf(filled)).toEqual([]);
    expect(searchOf({ ...filled, waiting: false })).toEqual([asked]);
  });

  it("ASK-001 keeps several boards, changes only the one on screen, and searches all of them", () => {
    const boards = [boardOf([jupiter], empty.look), boardOf([venus], empty.look)];
    const both = withBoards(empty, boards, false);
    expect(searchOf(both)).toEqual(boards);
    const changed = withArrangement({ ...both, shown: 1 }, [venus, jupiter]);
    expect(changed.boards).toEqual([[jupiter], [venus, jupiter]]);
    expect(changed.look.span).toBe("year");
  });

  it("does not search when one of several boards was emptied, because it would fit always", () => {
    const boards = [boardOf([jupiter], empty.look), boardOf([], empty.look)];
    expect(searchOf(withBoards(empty, boards, false))).toEqual([]);
  });

  it("drops old hours when the engine's board has none", () => {
    const night: Game = {
      ...empty,
      look: { ...empty.look, hours: { from: "20:00", to: "04:00" } },
    };
    expect(withBoards(night, [boardOf([jupiter], empty.look)], false).look.hours).toBeUndefined();
  });

  it("ASK-001 takes the purpose from a question, and keeps it when the question has none", () => {
    const asked = (more: Partial<AskBoards>): AskBoards => ({
      kind: "boards",
      boards: [boardOf([], empty.look)],
      understood: [],
      notUnderstood: [],
      questions: [],
      ...more,
    });
    const opening = withQuestion(empty, asked({ purpose: "opening", ownerNakshatra: 4 }));
    expect(opening.look.purpose).toEqual({ kind: "opening", nakshatra: 4 });
    expect(opening.waiting).toBe(true);
    expect(withQuestion(opening, asked({})).look.purpose).toEqual(opening.look.purpose);
    expect(withQuestion(opening, asked({ purpose: "arrangement" })).look.purpose.kind).toBe("any");
  });

  it("MUH-001 asks for the owner's nakshatra only while nobody has given it", () => {
    const opening: AskBoards = {
      kind: "boards",
      purpose: "opening",
      boards: [boardOf([], empty.look)],
      understood: [],
      notUnderstood: [],
      questions: [],
    };
    expect(lacksStar(withQuestion(empty, opening))).toBe(true);
    expect(searchOf({ ...withQuestion(empty, opening), waiting: false })).toEqual([]);
    const known = withQuestion(empty, { ...opening, ownerNakshatra: 4 });
    expect(lacksStar(known)).toBe(false);
    expect(lacksStar(withQuestion(known, opening))).toBe(false);
    expect(lacksStar(withQuestion(empty, { ...opening, purpose: "arrangement" }))).toBe(false);
  });
});
