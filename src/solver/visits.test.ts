import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { syntheticSky } from "../../tests/support/synthetic-sky.ts";
import { CHARTS, POINTS } from "../rules/index.ts";
import { interval, utcMs } from "../units/instant.ts";
import { LONG, SEED } from "./testing/boards.ts";
import { sourcesFor } from "./testing/fast-sky.ts";
import { countByReading, countVisits } from "./visits.ts";
import { windowsOf } from "./windows.ts";

const DAY = 86_400_000;
const sky = syntheticSky();

describe("BOARD-002 counting stays without finding their times", () => {
  it.each([0, 13, 60, -60])("equals reading every stay, at latitude %s", LONG, async (latitude) => {
    const { search } = sourcesFor(sky, 1, latitude);
    const anyWindows = fc
      .tuple(
        fc.integer({ min: 0, max: 72_000 }),
        fc.array(fc.tuple(fc.integer({ min: 1, max: 9 * DAY }), fc.integer({ min: 1, max: DAY })), {
          minLength: 1,
          maxLength: 6,
        }),
      )
      .map(([day, lengths]) => {
        let at = sky.range.start + day * DAY;
        return windowsOf(
          lengths.map(([length, gap]) => {
            const start = at;
            at += length + gap;
            return interval(utcMs(start), utcMs(start + length));
          }),
        );
      });
    await fc.assert(
      fc.property(
        fc.constantFrom(...POINTS),
        fc.constantFrom(...CHARTS),
        anyWindows,
        (point, chart, within) => {
          expect(countVisits(point, chart, within, search)).toEqual(
            countByReading({ kind: "sign", body: point, chart }, within, search),
          );
        },
      ),
      { numRuns: 300, seed: SEED, endOnFailure: true },
    );
  });

  it.each(["sun", "moon", "rahu", "ketu"] as const)("keeps count of %s over 200 years", (point) => {
    const { search } = sourcesFor(sky);
    const within = windowsOf([sky.range]);
    for (const chart of CHARTS) {
      expect(countVisits(point, chart, within, search)).toEqual(
        countByReading({ kind: "sign", body: point, chart }, within, search),
      );
    }
  });

  it(
    "keeps count of the Moon when time and angle disagree about the last round",
    LONG,
    async () => {
      // Its speed varies, so after 27.32 days it can be a little short of a full round or past it.
      const { search } = sourcesFor(sky);
      const anyMonths = fc.record({
        day: fc.integer({ min: 0, max: 70_000 }),
        rounds: fc.integer({ min: 1, max: 30 }),
        off: fc.integer({ min: -DAY / 2, max: DAY / 2 }),
        chart: fc.constantFrom(...CHARTS),
      });
      await fc.assert(
        fc.property(anyMonths, ({ day, rounds, off, chart }) => {
          const start = sky.range.start + day * DAY;
          const end = Math.round(start + rounds * 27.321661 * DAY + off);
          const within = windowsOf([interval(utcMs(start), utcMs(end))]);
          expect(countVisits("moon", chart, within, search)).toEqual(
            countByReading({ kind: "sign", body: "moon", chart }, within, search),
          );
        }),
        { numRuns: 300, seed: SEED, endOnFailure: true },
      );
    },
  );

  it("keeps count of the Lagnam near a whole number of rounds", () => {
    const { search } = sourcesFor(sky);
    const round = 0.99726966 * DAY;
    const start = Date.UTC(2026, 0, 1);
    for (const rounds of [1, 2, 30]) {
      for (const off of [-90_000, -1000, 0, 1000, 90_000]) {
        const within = windowsOf([
          interval(utcMs(start), utcMs(Math.round(start + rounds * round + off))),
        ]);
        expect(countVisits("lagnam", "D9", within, search)).toEqual(
          countByReading({ kind: "sign", body: "lagnam", chart: "D9" }, within, search),
        );
      }
    }
  });
});
