import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { BirthInput, Board } from "../present/contract.ts";
import { createEngine } from "./index.ts";
import { anySample, signsAt } from "./testing/boards.ts";
import { CHENNAI, LONDON, REAL_DATA } from "./testing/real-data.ts";

const engine = createEngine(REAL_DATA);
await engine.setLanguage("en");

// An invented birth.
const birth: BirthInput = { place: CHENNAI, when: { date: "2026-12-24", time: "12:00" } };

describe("FAME-001 people who share something with a birth", () => {
  it("FAME-002 names the collection, the recorded birth date and how rare it is", async () => {
    const people = await engine.sharedWith(birth);
    expect(people.length).toBeGreaterThan(1);
    expect(new Set(people.map(({ id }) => id)).size).toBe(people.length);
    for (const { born, shared, rarity, source } of people) {
      expect(born).toMatch(/^\d{1,2} \w+ \d{4}$/);
      expect(shared).toMatch(/^In both charts, /);
      expect(rarity).toMatch(/in this collection$/);
      expect(source).toBe("Wikidata");
    }
  });

  it("FAME-003 never speaks of the Lagnam or a house", async () => {
    for (const { shared } of await engine.sharedWith(birth)) {
      expect(shared).not.toMatch(/Lagnam|house/);
    }
  });

  it("FAME-004 puts other people first for a Tamil reader when things are equally rare", async () => {
    await engine.setLanguage("ta");
    const tamil = await engine.sharedWith(birth);
    await engine.setLanguage("en");
    expect(tamil.map(({ shared }) => shared)[0]).toMatch(/^இரண்டு ஜாதகங்களிலும் /);
  });

  it("TIME-002 waits for the answer when a clock change makes the time unclear", async () => {
    const unclear = { place: LONDON, when: { date: "2026-10-25", time: "01:30" } };
    expect(await engine.sharedWith(unclear)).toEqual([]);
    expect((await engine.sharedWith({ ...unclear, timeChoice: "first" })).length).toBeGreaterThan(
      0,
    );
  });
});

describe("FAME-006 people born under a board", () => {
  it("really were, by their recorded birth date", async () => {
    const names = { sun: "the Sun", jupiter: "Jupiter", saturn: "Saturn" } as const;
    let seen = 0;
    const someBoard = anySample({ days: 1, pieces: 1 });
    await fc.assert(
      fc.asyncProperty(
        someBoard,
        fc.constantFrom("sun", "jupiter", "saturn"),
        async (one, body) => {
          const at = signsAt(one.board.place, one.hit);
          const sign = at({ body, chart: "D1" }) as Board["placements"][number]["sign"];
          const board: Board = {
            ...one.board,
            placements: [{ body, chart: "D1", sign, wish: "must" }],
          };
          for (const { born, shared } of await engine.sharedWith(board)) {
            // The planet data begins in 1899, and some people were born before that.
            if (Number(born.slice(-4)) < 1900) continue;
            expect(
              shared.startsWith(`On your board and in this person's chart, ${names[body]}`),
            ).toBe(true);
            // Without a birth time the sign holds all day, so noon in London has it too.
            const noon = signsAt(LONDON, Date.parse(`${born} 12:00 UTC`));
            expect(noon({ body, chart: "D1" })).toBe(sign);
            seen++;
          }
        },
      ),
      { numRuns: 20 },
    );
    expect(seen).toBeGreaterThan(50);
  });

  it("says nothing for an empty board or a Lagnam alone", async () => {
    const empty: Board = { place: CHENNAI, from: "2026-01-01", to: "2026-12-31", placements: [] };
    expect(await engine.sharedWith(empty)).toEqual([]);
    const lagnam = { body: "lagnam", chart: "D1", sign: 4, wish: "must" } as const;
    expect(await engine.sharedWith({ ...empty, placements: [lagnam] })).toEqual([]);
  });
});
