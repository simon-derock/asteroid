import { describe, expect, it } from "vitest";
import type { Sky } from "../ephemeris/index.ts";
import type { Board, Engine } from "../present/contract.ts";
import { openIndex, search, sourcesAt, squaresFor, windowsOf, wishesOf } from "../solver/index.ts";
import { sign } from "../units/angle.ts";
import { utcMs } from "../units/instant.ts";
import { createEngine } from "./index.ts";
import { preparing } from "./prepare.ts";
import { resultOf, sky } from "./testing/boards.ts";
import { CHENNAI, NOW, REAL_DATA } from "./testing/real-data.ts";

const board: Board = {
  place: CHENNAI,
  from: "2027-01-01",
  to: "2036-12-31",
  placements: [
    { body: "mars", chart: "D1", sign: 10, wish: "must" },
    { body: "moon", chart: "D9", sign: 4, wish: "must" },
  ],
};

/** One turn of the event loop. */
const rest = () => new Promise<void>((resolve) => setImmediate(resolve));

describe("SOLVE-009 working ahead", () => {
  /** The real sky, which notes every instant it is asked about. */
  function watched() {
    const asked: number[] = [];
    const exactSiderealLongitude: Sky["exactSiderealLongitude"] = (body, at) => {
      asked.push(at);
      return sky.exactSiderealLongitude(body, at);
    };
    return { asked, index: openIndex({ ...sky, exactSiderealLongitude }) };
  }

  it("BUD-004 takes the years around now first", () => {
    const { asked, index } = watched();
    for (const _ of preparing(index, utcMs(NOW)).near);
    // A block of the index can begin some years before the first one that is wanted.
    const isNear = (at: number) => at > Date.UTC(2020, 0, 1) && at < Date.UTC(2046, 0, 1);
    expect(asked.length).toBeGreaterThan(1000);
    expect(asked.filter((at) => !isNear(at))).toEqual([]);
  });

  it("BUD-003 BUD-004 leaves no planet to calculate for squares and searches", () => {
    const { asked, index } = watched();
    for (const _ of preparing(index, utcMs(NOW)).far);
    asked.length = 0;
    const sources = sourcesAt(index);
    const within = windowsOf([sky.range]);
    const pieces = (["mars", "venus", "moon"] as const).map((body) => ({
      body,
      chart: "D9" as const,
      sign: sign(4),
      wish: "must" as const,
    }));
    expect(search({ boards: [wishesOf(pieces)], within }, sources).length).toBeGreaterThan(0);
    expect(asked).toEqual([]);
    squaresFor("mercury", pieces, within, sources);
    expect(asked).toEqual([]);
  });

  it("starts from any clock, also one that is decades off", () => {
    for (const now of [0, Date.UTC(1890, 0, 1), Date.UTC(2150, 0, 1)]) {
      expect(preparing(openIndex(sky), utcMs(now)).near.next().done).toBe(false);
    }
  });

  it("drops the squares of a board that the user has left", async () => {
    const engine = createEngine({ ...REAL_DATA, rest });
    const left = engine.squares(board, "sun");
    const now = engine.squares({ ...board, to: "2030-12-31" }, "sun");
    await expect(left).rejects.toThrow("newer board");
    expect((await now).squares.D1).toHaveLength(12);
  });

  it("BOARD-002 answers all pieces of one board at the same time", async () => {
    const engine = createEngine({ ...REAL_DATA, rest });
    const pieces = ["sun", "moon", "jupiter", "lagnam"] as const;
    const views = await Promise.all(pieces.map((piece) => engine.squares(board, piece)));
    expect(views).toHaveLength(pieces.length);
  });

  it("changes no answer, whether it is finished or not", async () => {
    const answers = async (engine: Engine) => [
      await engine.day(CHENNAI, "2026-12-24"),
      await engine.squares(board, "sun"),
      await resultOf(engine, [board]),
    ];
    const plain = createEngine(REAL_DATA);
    const ahead = createEngine({ ...REAL_DATA, rest });
    expect(await answers(ahead)).toEqual(await answers(plain));
  });
});
