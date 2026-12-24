import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { Board } from "../present/contract.ts";
import { createEngine } from "./index.ts";
import { anySample, clockAt, fits, resultOf } from "./testing/boards.ts";
import { CHENNAI, LONDON, LONGYEARBYEN, REAL_DATA } from "./testing/real-data.ts";

const SECOND = 1000;
const DAY = 86_400_000;
const LONG = { timeout: 120_000 };

const engine = createEngine(REAL_DATA);
await engine.setLanguage("en");

const search = (...boards: readonly Board[]) => resultOf(engine, boards);
const january: Board = { place: CHENNAI, from: "2026-01-01", to: "2026-01-31", placements: [] };

/** Whether the board leaves this instant open, by dates and hours on the clocks of the place. */
function isOpen({ place, from, to, hours }: Board, at: number): boolean {
  const { date, time } = clockAt(at, place.zone);
  const clock = time.slice(0, 5);
  if (!hours) return date >= from && date <= to;
  const end = hours.to === "00:00" ? "24:00" : hours.to;
  if (end >= hours.from) {
    return date >= from && date <= to && clock >= hours.from && clock < end;
  }
  // After midnight it is still the night of the date before.
  const night = clock < end ? clockAt(at - DAY, place.zone).date : date;
  return night >= from && night <= to && (clock >= hours.from || clock < end);
}

describe("windows on the real sky, checked with chartAt", () => {
  it(
    "SOLVE-004 hold from their first second to their last, and not one second outside",
    LONG,
    async () => {
      let checked = 0;
      let cut = 0;
      await fc.assert(
        fc.asyncProperty(anySample({ days: 40, pieces: 4 }), async ({ board, hit }) => {
          const { windows, total } = await search(board);
          expect(total).toBe(windows.length);
          // The board was made from this moment, so one of the windows has to hold it (SOLVE-003).
          expect(windows.some(({ startUtc, endUtc }) => startUtc <= hit && hit < endUtc)).toBe(
            true,
          );
          for (const { startUtc, endUtc } of windows.slice(0, 40)) {
            for (const inside of [startUtc, (startUtc + endUtc) / 2, endUtc - 1]) {
              expect(fits(board, Math.floor(inside)) && isOpen(board, inside)).toBe(true);
            }
            for (const outside of [startUtc - SECOND, startUtc - 1, endUtc, endUtc + SECOND - 1]) {
              const open = isOpen(board, outside);
              // A very short gap can lie between two windows, so a second is not always enough.
              const other = windows.some((w) => w.startUtc <= outside && outside < w.endUtc);
              if (!open) cut++;
              else expect(fits(board, outside)).toBe(other);
              checked++;
            }
          }
        }),
        { numRuns: 120 },
      );
      expect(checked).toBeGreaterThan(1500);
      expect(cut).toBeLessThan(checked / 2);
    },
  );

  it("SOLVE-002 finds the same as asking at every quarter of an hour", LONG, async () => {
    await fc.assert(
      fc.asyncProperty(anySample({ days: 6, pieces: 3 }), async ({ board }) => {
        const { windows } = await search(board);
        const start = Date.parse(`${board.from}T00:00:00Z`) - DAY;
        const end = Date.parse(`${board.to}T00:00:00Z`) + 2 * DAY;
        for (let at = start; at < end; at += 900 * SECOND) {
          const found = windows.some(({ startUtc, endUtc }) => startUtc <= at && at < endUtc);
          expect(found).toBe(isOpen(board, at) && fits(board, at));
        }
      }),
      { numRuns: 15 },
    );
  });

  it.each([
    { from: "09:00", to: "18:00" },
    { from: "20:00", to: "04:00" },
    { from: "18:30", to: "00:00" },
    { from: "00:00", to: "00:00" },
  ])("keeps to the hours from $from to $to", LONG, async (hours) => {
    await fc.assert(
      fc.asyncProperty(anySample({ days: 6, pieces: 1 }), async ({ board: open }) => {
        const board = { ...open, hours };
        const { windows } = await search(board);
        const start = Date.parse(`${board.from}T00:00:00Z`) - DAY;
        const end = Date.parse(`${board.to}T00:00:00Z`) + 3 * DAY;
        for (let at = start; at < end; at += 900 * SECOND) {
          const found = windows.some(({ startUtc, endUtc }) => startUtc <= at && at < endUtc);
          expect(found).toBe(isOpen(board, at) && fits(board, at));
        }
      }),
      { numRuns: 5 },
    );
  });
});

describe("a search", () => {
  it("SOLVE-001 shows the reference value: the Sun enters Magaram", async () => {
    const board: Board = {
      ...january,
      placements: [{ body: "sun", chart: "D1", sign: 10, wish: "must" }],
    };
    const { windows } = await search(board);
    expect(windows).toHaveLength(1);
    expect(windows[0]).toMatchObject({
      day: "Wednesday, 14 January 2026",
      start: "3:07 pm",
      end: "1 February, 12:00 am",
      length: "17 days 8 hours",
      highlights: [],
      facts: [],
    });
  });

  it("covers the last date there is", async () => {
    const { windows } = await search({ ...january, from: "2099-12-31", to: "2099-12-31" });
    expect(windows).toHaveLength(1);
    expect((windows[0]?.endUtc ?? 0) - (windows[0]?.startUtc ?? 0)).toBe(DAY);
  });

  it("finds nothing when the dates are the wrong way round, and without a board", async () => {
    const nothing = { windows: [], total: 0, suggestions: [] };
    expect(await search({ ...january, from: "2026-02-01" })).toEqual(nothing);
    expect(await search()).toEqual(nothing);
  });

  it("finds nothing near the poles for a board with a Lagnam, and still finds planets", async () => {
    const sun = { body: "sun", chart: "D1", sign: 10, wish: "must" } as const;
    const north = { ...january, place: LONGYEARBYEN };
    const withLagnam = { ...north, placements: [sun, { ...sun, body: "lagnam" as const }] };
    expect((await search(withLagnam)).total).toBe(0);
    expect((await search({ ...north, placements: [sun] })).total).toBe(1);
  });
});

describe("several boards", () => {
  it("a time fits when it fits any of them, also with different hours", LONG, async () => {
    const two = anySample({ days: 5, pieces: 2 }).chain((one) =>
      anySample({ days: 5, pieces: 2 }).map((other) => [one.board, other.board] as const),
    );
    await fc.assert(
      fc.asyncProperty(two, fc.boolean(), async ([one, other], withHours) => {
        const { place, from, to } = one;
        const boards: readonly Board[] = [
          { ...one, ...(withHours ? { hours: { from: "06:00", to: "12:00" } } : {}) },
          {
            ...other,
            ...{ place, from, to },
            ...(withHours ? { hours: { from: "10:00", to: "17:00" } } : {}),
          },
        ];
        const { windows } = await search(...boards);
        for (let i = 1; i < windows.length; i++) {
          expect(windows[i]?.startUtc).toBeGreaterThan(windows[i - 1]?.endUtc ?? 0);
        }
        const start = Date.parse(`${from}T00:00:00Z`) - DAY;
        for (let at = start; at < start + 13 * DAY; at += 900 * SECOND) {
          const found = windows.some(({ startUtc, endUtc }) => startUtc <= at && at < endUtc);
          expect(found).toBe(boards.some((board) => isOpen(board, at) && fits(board, at)));
        }
      }),
      { numRuns: 12 },
    );
  });
});

describe("SOLVE-007 what is only preferred", () => {
  it("never removes a window, and puts the best ones first", LONG, async () => {
    const shape = { days: 60, pieces: 4, wishes: ["must", "prefer"] as const };
    await fc.assert(
      fc.asyncProperty(anySample(shape), async ({ board }) => {
        const must = board.placements.filter(({ wish }) => wish === "must");
        const prefer = board.placements.filter(({ wish }) => wish === "prefer");
        const { windows } = await search(board);
        const plain = await search({ ...board, placements: must });
        const inTime = [...windows].sort((a, b) => a.startUtc - b.startUtc);
        expect(inTime).toEqual(plain.windows);
        if (prefer.length !== 1) return;
        // With a single wish, the windows in which it comes true are a search of their own.
        const both = await search({
          ...board,
          placements: board.placements.map((piece) => ({ ...piece, wish: "must" as const })),
        });
        const met = windows.map(({ startUtc, endUtc }) =>
          both.windows.some((w) => w.startUtc < endUtc && w.endUtc > startUtc),
        );
        const firstWithout = met.indexOf(false);
        expect(met.slice(firstWithout === -1 ? met.length : firstWithout)).not.toContain(true);
      }),
      { numRuns: 30 },
    );
  });
});

describe("SOLVE-006 when nothing matches", () => {
  const impossible: Board = {
    ...january,
    placements: [
      { body: "sun", chart: "D1", sign: 3, wish: "must" },
      { body: "saturn", chart: "D1", sign: 12, wish: "must" },
    ],
  };

  it("offers changes, and each one gives as many times as it says", LONG, async () => {
    const { total, suggestions } = await search(impossible);
    expect(total).toBe(0);
    expect(suggestions.length).toBeGreaterThan(0);
    for (const { board, matches } of suggestions) {
      expect(matches).toBeGreaterThan(0);
      expect((await search(board)).total).toBe(matches);
    }
  });

  it("points at the right board among several", async () => {
    const further = { ...impossible.placements[1], sign: 1 } as Board["placements"][number];
    const worse = {
      ...impossible,
      placements: [...impossible.placements.slice(0, 1), further],
    };
    const { suggestions } = await search(worse, impossible);
    for (const { board, matches } of suggestions) {
      expect((await search(board)).total).toBe(matches);
    }
    // Saturn is right on the second board only, so only the Sun has to move there.
    expect(suggestions.every(({ board }) => board.placements[1]?.sign === 12)).toBe(true);
  });
});

describe("SOLVE-008 SOLVE-009 running and stopping", () => {
  it("says how far it has come, and shows each time as soon as that part is searched", async () => {
    // The Moon is in Kadagam for about two days in each of the twelve months.
    const board: Board = {
      ...january,
      to: "2026-12-31",
      placements: [{ body: "moon", chart: "D1", sign: 4, wish: "must" }],
    };
    const [start, end] = [Date.UTC(2025, 11, 31, 18, 30), Date.UTC(2026, 11, 31, 18, 30)];
    const seen: number[] = [];
    let done = 0;
    for await (const event of engine.search([board], new AbortController().signal)) {
      if (event.kind === "progress") {
        expect(event.done).toBeGreaterThanOrEqual(done);
        done = event.done;
      } else if (event.kind === "window") {
        const share = (event.window.startUtc - start) / (end - start);
        // A window belongs to the part that has just been searched, so it is never far ahead.
        expect(share).toBeGreaterThanOrEqual(done - 0.001);
        seen.push(done);
      }
    }
    expect(done).toBe(1);
    expect(seen.length).toBeGreaterThanOrEqual(13);
    expect(new Set(seen).size).toBeGreaterThan(3);
    expect(Math.max(...seen)).toBeGreaterThan(0.5);
  });

  const tenYears: Board = {
    place: LONDON,
    from: "2026-01-01",
    to: "2035-12-31",
    placements: [
      { body: "lagnam", chart: "D9", sign: 4, wish: "must" },
      { body: "moon", chart: "D1", sign: 4, wish: "must" },
    ],
  };

  it("gives the same events on every run, also from a new engine", LONG, async () => {
    const eventsOf = async (by: Pick<typeof engine, "search">) => {
      const events: unknown[] = [];
      for await (const event of by.search([tenYears], new AbortController().signal)) {
        events.push(event);
      }
      return events;
    };
    const first = await eventsOf(engine);
    const again = createEngine(REAL_DATA);
    await again.setLanguage("en");
    expect(first.length).toBeGreaterThan(1000);
    expect(await eventsOf(engine)).toEqual(first);
    expect(await eventsOf(again)).toEqual(first);
  });

  it("stops at the next event after it is cancelled, without a last event", LONG, async () => {
    for (const stopAfter of [1, 2, 50]) {
      const control = new AbortController();
      const kinds: string[] = [];
      for await (const { kind } of engine.search([tenYears], control.signal)) {
        kinds.push(kind);
        if (kinds.length === stopAfter) control.abort();
      }
      expect(kinds).toHaveLength(stopAfter);
      expect(kinds).not.toContain("finished");
    }
    const control = new AbortController();
    control.abort();
    for await (const _ of engine.search([tenYears], control.signal)) throw new Error("not stopped");
  });

  it("never works long between two events", LONG, async () => {
    await engine.day(CHENNAI, "2026-12-24");
    const pauses: number[] = [];
    let last = performance.now();
    for await (const _ of engine.search([tenYears], new AbortController().signal)) {
      pauses.push(performance.now() - last);
      last = performance.now();
    }
    // A busy machine can stop any single step, so the limit is for all but one in a hundred.
    const [slow = 0] = pauses.sort((a, b) => a - b).slice(Math.floor(pauses.length * 0.99));
    expect(slow).toBeLessThan(50);
  });
});
