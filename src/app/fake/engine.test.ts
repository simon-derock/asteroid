import { describe, expect, it } from "vitest";
import type { Board, Engine, SearchEvent } from "../../present/contract.ts";
import { termsIn } from "../../present/terms.ts";
import { createFakeEngine } from "./engine.ts";

const WHEN = { from: "2027-01-01", to: "2027-12-31" };

async function start(): Promise<{ engine: Engine; empty: Board }> {
  const engine = createFakeEngine(0);
  const [place] = await engine.findPlaces("Chennai");
  if (!place) throw new Error("the fake has no Chennai");
  return { engine, empty: { ...WHEN, place, placements: [] } };
}

async function all(events: AsyncIterable<SearchEvent>): Promise<readonly SearchEvent[]> {
  const list: SearchEvent[] = [];
  for await (const event of events) list.push(event);
  return list;
}

describe("fake engine", () => {
  it("finds as many windows as it promised on the square", async () => {
    const { engine, empty } = await start();
    const { squares } = await engine.squares(empty, "moon");
    const square = squares.D1.find((s) => s.matches > 0);
    if (!square) throw new Error("no square for the Moon");
    const board: Board = {
      ...empty,
      placements: [{ body: "moon", chart: "D1", sign: square.sign, wish: "must" }],
    };
    const events = await all(engine.search([board], new AbortController().signal));
    expect(events.filter((e) => e.kind === "window")).toHaveLength(square.matches);
    expect(events.at(-1)).toMatchObject({ kind: "finished", total: square.matches });
  });

  it("ends quietly when a search is cancelled", async () => {
    const { engine, empty } = await start();
    const control = new AbortController();
    const seen: SearchEvent[] = [];
    const placements: Board["placements"] = [{ body: "moon", chart: "D1", sign: 2, wish: "must" }];
    for await (const event of engine.search([{ ...empty, placements }], control.signal)) {
      seen.push(event);
      control.abort();
    }
    expect(seen).toHaveLength(1);
  });

  it("explains closed squares and offers a change that works when nothing fits", async () => {
    const { engine, empty } = await start();
    const { locked, squares } = await engine.squares(empty, "saturn");
    expect(locked).toBe(squares.D1.filter((s) => s.matches > 0).length === 1);
    const closed = squares.D1.find((s) => s.matches === 0);
    if (!closed) throw new Error("Saturn reaches every sign in a year");
    expect(closed.why).toBeTruthy();
    const board: Board = {
      ...empty,
      placements: [{ body: "saturn", chart: "D1", sign: closed.sign, wish: "must" }],
    };
    const [last] = (await all(engine.search([board], new AbortController().signal))).slice(-1);
    if (last?.kind !== "finished") throw new Error("the search did not finish");
    const [change] = last.suggestions;
    if (!change) throw new Error("no suggestion");
    const again = await all(engine.search([change.board], new AbortController().signal));
    expect(again.at(-1)).toMatchObject({ kind: "finished", total: change.matches });
  });

  it("reads a question in both languages, with the towns of the fake", async () => {
    const { engine, empty } = await start();
    const next = new Date().getFullYear() + 1;
    for (const text of [
      "Jupiter in Kadagam next year in Madurai",
      "அடுத்த ஆண்டு கடகத்தில் குரு, மதுரையில்",
    ]) {
      const asked = await engine.ask(text, empty);
      if (asked.kind !== "boards") throw new Error(asked.kind);
      expect(asked.boards[0]?.placements).toEqual([
        { body: "jupiter", chart: "D1", sign: 4, wish: "must" },
      ]);
      expect(asked.boards[0]).toMatchObject({ from: `${next}-01-01`, place: { name: "Madurai" } });
      expect(asked.notUnderstood).toEqual([]);
    }
    const open = await engine.ask("open a shop in London", empty);
    const [question] = open.questions;
    expect(question?.options).toHaveLength(2);
    const chosen = await engine.ask("open a shop in London", empty, { [question?.id ?? ""]: 1 });
    expect(chosen).toMatchObject({ kind: "boards", purpose: "opening", questions: [] });
  });

  it("MUH-003 fills every part of each slot without a gap, in the order given", async () => {
    const { engine, empty } = await start();
    const slots = [
      { date: "2027-02-03", from: "22:00", to: "01:00" },
      { date: "2027-01-15", from: "09:00", to: "13:00" },
    ];
    const view = await engine.compare(slots, empty);
    expect(view.slots.map(({ date }) => date)).toEqual(["2027-02-03", "2027-01-15"]);
    for (const { lagnam, nakshatra, tithi, tamilDays, pieces } of view.slots) {
      for (const parts of [lagnam, nakshatra, tithi, tamilDays]) {
        expect(parts.length).toBeGreaterThan(0);
      }
      expect(pieces).toEqual([]);
    }
  });

  it("asks which of two times is meant when the clocks went back", async () => {
    const { engine } = await start();
    const [place] = await engine.findPlaces("London");
    if (!place) throw new Error("the fake has no London");
    // An invented birth, on a night when the clocks went back.
    const birth = { place, when: { date: "2001-10-28", time: "01:30" } };
    const question = await engine.chart(birth);
    if (question.kind !== "timeQuestion") throw new Error("no question");
    const [first] = question.choices;
    expect(await engine.chart({ ...birth, timeChoice: first?.id ?? "" })).toMatchObject({
      kind: "chart",
    });
  });

  it("the stand-in glossary fills the shape of the real one", () => {
    for (const language of ["ta", "en"] as const) {
      const { signs, nakshatras } = termsIn(language);
      expect(signs).toHaveLength(12);
      expect(new Set(signs.map((s) => s.short)).size).toBe(12);
      expect(nakshatras).toHaveLength(27);
    }
  });
});
