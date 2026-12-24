import { describe, expect, it } from "vitest";
import type { AskView, Board } from "../present/contract.ts";
import { createEngine } from "./index.ts";
import { CHENNAI, LONGYEARBYEN, REAL_DATA } from "./testing/real-data.ts";

const engine = createEngine(REAL_DATA);
const CURRENT: Board = {
  placements: [],
  place: CHENNAI,
  from: "2026-12-24",
  to: "2027-12-24",
};

function boardOf(view: AskView): Board {
  const [board] = view.kind === "boards" ? view.boards : [];
  if (!board) throw new Error(`no board: ${view.kind}`);
  return board;
}

describe("ask", () => {
  it("ASK-001 reads a question about a real town and next year", async () => {
    await engine.setLanguage("ta");
    const view = await engine.ask("அடுத்த வருஷம் மதுரையில கடை திறக்க நல்ல நேரம், காலையில", CURRENT);
    expect(view).toMatchObject({ purpose: "opening" });
    expect(boardOf(view)).toMatchObject({
      place: { name: "மதுரை", zone: "Asia/Kolkata" },
      from: "2027-01-01",
      to: "2027-12-31",
      hours: { from: "06:00", to: "12:00" },
    });
  });

  it("takes the start of a Tamil month from the sky (PAN-004)", async () => {
    const board = boardOf(await engine.ask("தை மாதம் குரு கடகத்தில்", CURRENT));
    expect(board).toMatchObject({ from: "2027-01-15", to: "2027-02-12" });
  });

  it("reads Tamil months up to both ends of the years that can be calculated", async () => {
    await engine.setLanguage("en");
    const range = async (text: string) => {
      const { from, to } = boardOf(await engine.ask(text, CURRENT));
      return `${from} ${to}`;
    };
    const kept = `${CURRENT.from} ${CURRENT.to}`;
    expect(await range("Jupiter in Cancer, Aadi 1900")).toMatch(/^1900-07-1\d 1900-08-1\d$/);
    expect(await range("Jupiter in Cancer, Karthigai month 2099")).toMatch(
      /^2099-11-1\d 2099-12-1\d$/,
    );
    expect(await range("Jupiter in Cancer, Aadi 1899")).toBe(kept);
    expect(await range("Jupiter in Cancer, Aadi 2100")).toBe(kept);
  });

  it("gives a Tamil month back where the Sun does not rise when it begins", async () => {
    const view = await engine.ask("Thai month, Jupiter in Cancer", {
      ...CURRENT,
      place: LONGYEARBYEN,
    });
    expect(boardOf(view).from).toBe(CURRENT.from);
    expect(view.notUnderstood.length).toBeGreaterThan(0);
  });

  it("gives a board that the search takes as it is", async () => {
    await engine.setLanguage("en");
    const view = await engine.ask("Jupiter in Cancer and Saturn in Pisces in 2027", CURRENT);
    const windows = [];
    for await (const event of engine.search([boardOf(view)], new AbortController().signal)) {
      if (event.kind === "window") windows.push(event.window);
    }
    expect(windows.map(({ date }) => date)).toEqual(["2027-01-25"]);
  });

  it("answers a question that cannot wait without the file of places", async () => {
    const alone = createEngine({
      ...REAL_DATA,
      places: () => Promise.reject(new Error("no connection")),
    });
    expect(await alone.ask("I want to kill myself", CURRENT)).toMatchObject({
      kind: "reachOut",
      call: { number: "14416" },
    });
    const view = await alone.ask("Jupiter in Cancer in Madurai", CURRENT);
    expect(boardOf(view).place).toBe(CHENNAI);
    expect(view.notUnderstood.flatMap(({ words }) => words).join(" ")).toContain("Madurai");
  });

  it.each([
    ["திருச்சி", "திருச்சிராப்பள்ளி"],
    ["தஞ்சை", "தஞ்சாவூர்"],
    ["நெல்லை", "திருநெல்வேலி"],
    ["கோவை", "கோயம்புத்தூர்"],
    ["காஞ்சி", "காஞ்சிபுரம்"],
    ["New York", "நியூயார்க் நகரம்"],
  ])("knows %s as people call it every day", async (name, full) => {
    await engine.setLanguage("ta");
    const view = await engine.ask(`${name} Jupiter in Cancer`, CURRENT);
    expect(boardOf(view).place.name).toBe(full);
    expect(boardOf(view).place).not.toHaveProperty("nameLanguage");
    expect(view.questions).toEqual([]);
  });
});
