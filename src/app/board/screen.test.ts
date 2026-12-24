import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Board, Language, SquaresView, SquareView } from "../../present/contract.ts";
import { createFakeEngine } from "../fake/engine.ts";
import { fakeTerms } from "../fake/terms.ts";
import type { Arrangement } from "../state/arrangement.ts";
import { UiProvider } from "../ui.tsx";
import { wordsIn } from "../words/index.ts";
import { Ring } from "./ring.tsx";
import { lockedSign, Tray } from "./tray.tsx";
import type { Squares } from "./use-search.ts";

// What the first drawing of a part says, without a browser. src/app/browser covers the rest.

const draw = (
  language: Language,
  part: Parameters<typeof createElement>[0],
  props: object,
): string =>
  renderToStaticMarkup(
    createElement(UiProvider, { language, children: createElement(part, props) }),
  );

const never = (): void => undefined;
const tray = (language: Language, squares: Squares, arrangement: Arrangement = []): string =>
  draw(language, Tray as never, {
    arrangement,
    squares,
    held: undefined,
    onPick: never,
    onPointerDown: never,
  });

const only = (sign: number): SquaresView => {
  const row = Array.from({ length: 12 }, (_, at): SquareView => {
    const here = (at + 1) as SquareView["sign"];
    return here === sign ? { sign: here, matches: 1 } : { sign: here, matches: 0, why: "far" };
  });
  return { locked: true, squares: { D1: row, D9: row, D10: row } };
};

describe("board on screen", () => {
  it("CHART-002 draws twelve named squares around one open courtyard", () => {
    for (const language of ["ta", "en"] as const) {
      const html = draw(language, Ring as never, {
        name: "D1",
        label: "chart",
        face: () => ({ label: "square", tokens: null }),
        courtyard: "sky",
      });
      expect(html.match(/data-square=/g)).toHaveLength(12);
      expect(html.match(/class="courtyard"/g)).toHaveLength(1);
      for (const { name } of fakeTerms(language).signs) expect(html).toContain(name);
    }
  });

  it("BOARD-004 has one piece in the tray for Rahu and Ketu together", () => {
    const html = tray("en", {});
    expect(html.match(/data-piece=/g)).toHaveLength(9);
    expect(html).toContain('aria-label="Rahu, Ketu, not placed"');
    expect(html).not.toContain('data-piece="ketu"');
  });

  it("BOARD-005 shows a planet as locked, with the sign it stays in", () => {
    expect(lockedSign({ saturn: only(12) }, "saturn")).toBe(12);
    expect(lockedSign({ saturn: { ...only(12), locked: false } }, "saturn")).toBeUndefined();
    expect(lockedSign({}, "saturn")).toBeUndefined();
    const html = tray("en", { saturn: only(12) });
    expect(html).toContain('aria-label="Saturn, stays in Meenam for these dates"');
    expect(html.match(/is-locked/g)).toHaveLength(1);
  });

  it("BOARD-001 says in which square of which chart a placed piece stands", () => {
    const placed: Arrangement = [
      { body: "moon", chart: "D1", sign: 2, wish: "must" },
      { body: "moon", chart: "D9", sign: 7, wish: "must" },
    ];
    expect(tray("en", {}, placed)).toContain("Moon, in Rasi (D1) Rishabam, Navamsam (D9) Thulam");
  });

  it("BOARD-003 always has a reason to show, even when the engine gives none", () => {
    for (const language of ["ta", "en"] as const) {
      const { whyUnavailable } = wordsIn(language).board;
      expect(whyUnavailable("A", "B")).toMatch(/A.*B/);
    }
  });

  it("BOARD-002 BOARD-006 the stand-in engine answers for all three charts at once", async () => {
    const engine = createFakeEngine(0);
    const [place] = await engine.findPlaces("Chennai");
    if (!place) throw new Error("no place");
    const board: Board = {
      place,
      from: "2027-01-01",
      to: "2027-12-31",
      placements: [{ body: "moon", chart: "D1", sign: 2, wish: "must" }],
    };
    const { squares } = await engine.squares(board, "moon");
    expect(squares.D9.filter((square) => square.matches > 0)).toHaveLength(9);
    expect(squares.D10.filter((square) => square.matches > 0)).toHaveLength(10);
    for (const square of squares.D9) expect(square.matches > 0).toBe(square.why === undefined);
  });
});
