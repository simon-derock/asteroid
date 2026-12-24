import { describe, expect, it } from "vitest";
import { syntheticSky } from "../../tests/support/synthetic-sky.ts";
import { lagnamAt, signIn } from "../rules/testing/stand-ins.ts";
import type { Mas } from "../units/angle.ts";
import { interval, type UtcMs, utcMs } from "../units/instant.ts";
import { LAGNAM_STEP, LagnamIndex } from "./lagnam-index.ts";
import { chartDivision } from "./sky-index.ts";
import { squaresFor, squaresInSteps } from "./squares.ts";
import { type Division, staysBetween } from "./stays.ts";
import { sourcesFor } from "./testing/fast-sky.ts";
import { windowsOf } from "./windows.ts";

const DAY = 86_400_000;
const sky = syntheticSky();

const whole = (chart: "D1" | "D9" | "D10"): Division => chartDivision(signIn, chart);
/** Only whether the sign is one of these. */
const only = (chart: "D1" | "D9" | "D10", ...signs: number[]): Division => {
  const division = whole(chart);
  return { ...division, values: division.values.map((sign) => (signs.includes(sign) ? 1 : 0)) };
};
const DIVISIONS: Readonly<Record<string, Division>> = {
  D1: whole("D1"),
  D9: whole("D9"),
  D10: whole("D10"),
  "one sign of D1": only("D1", 4),
  "one sign of D9": only("D9", 12),
  "one sign of D10, some parts of which touch": only("D10", 10),
  "three signs of D1": only("D1", 1, 2, 7),
  "every sign": only("D1", 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12),
  "no sign": only("D1"),
};

describe("SOLVE-002 the Lagnam's changes, predicted from one turn of the Earth to the next", () => {
  for (const latitude of [0, 13, 45, 60, -60]) {
    const lagnam = lagnamAt(sky, latitude, 80);
    const index = new LagnamIndex(lagnam, sky.range, 1);
    const longitudeAt = (at: number): number => lagnam(at as UtcMs);

    it.each(Object.entries(DIVISIONS))(
      `equal a full search at latitude ${latitude}: %s`,
      (key, division) => {
        for (const day of [0, 20_000, 46_000, 73_040]) {
          const at = sky.range.start + day * DAY;
          const { times, values, end } = index.staysAt(key, division, at);
          const start = times[0] as number;
          expect(start).toBeLessThanOrEqual(at);
          expect(end).toBeGreaterThan(at);
          const slow = staysBetween({ longitudeAt, step: LAGNAM_STEP }, division, start, end);
          expect(Array.from(times)).toEqual(Array.from(slow.times));
          expect(Array.from(values)).toEqual(Array.from(slow.values));
        }
      },
    );

    it(`knows the longitude at latitude ${latitude}, at changes and elsewhere`, () => {
      const { times } = index.staysAt("D1", whole("D1"), sky.range.start + 20_000 * DAY);
      for (const time of Array.from(times).slice(1)) {
        for (const at of [time - 2, time - 1, time, time + 1, time + 1000]) {
          expect(index.longitudeAt(at)).toBe(longitudeAt(at));
        }
      }
    });
  }

  it("looks about three times for each change, and not at all the second time", () => {
    let looks = 0;
    const lagnam = lagnamAt(sky, 13, 80);
    const counted = (at: UtcMs): Mas => {
      looks += 1;
      return lagnam(at);
    };
    const index = new LagnamIndex(counted, sky.range, 1);
    const { times } = index.staysAt("one", only("D9", 4), 0);
    expect(times.length).toBeGreaterThan(280);
    expect(looks / times.length).toBeLessThan(4.5);
    looks = 0;
    index.staysAt("one", only("D9", 4), (times[0] as number) + DAY);
    index.longitudeAt(times[7] as number);
    expect(looks).toBe(0);
  });

  it("forgets the oldest blocks instead of growing without end", () => {
    let looks = 0;
    const lagnam = lagnamAt(sky, 13, 80);
    const index = new LagnamIndex(
      (at) => {
        looks += 1;
        return lagnam(at);
      },
      sky.range,
      1,
      1000,
    );
    const D1 = whole("D1");
    for (let day = 0; day < 160; day += 16) index.staysAt("D1", D1, sky.range.start + day * DAY);
    looks = 0;
    index.staysAt("D1", D1, sky.range.start + 150 * DAY);
    expect(looks).toBe(0);
    index.staysAt("D1", D1, sky.range.start);
    expect(looks).toBeGreaterThan(0);
  });
});

describe("BOARD-002 squares in steps", () => {
  const { search } = sourcesFor(sky);
  const within = windowsOf([interval(utcMs(0), utcMs(100 * DAY))]);
  const lagnam = { body: "lagnam", chart: "D9", sign: 4, wish: "must" } as never;

  it("are the squares of the whole question, with pauses on the way", () => {
    const steps = squaresInSteps("moon", [lagnam], within, search);
    let pauses = 0;
    let step = steps.next();
    for (; !step.done; step = steps.next()) pauses += 1;
    expect(pauses).toBeGreaterThanOrEqual(6);
    expect(step.value).toEqual(squaresFor("moon", [lagnam], within, search));
  });

  it("stop working when nobody asks for the next step", () => {
    let looks = 0;
    const counted = sourcesFor(sky).search;
    const watched = {
      ...counted,
      lagnamAt: (at: UtcMs) => {
        looks += 1;
        return (counted.lagnamAt as (at: UtcMs) => Mas)(at);
      },
    };
    const steps = squaresInSteps("sun", [lagnam], within, watched);
    steps.next();
    const first = looks;
    // One block of D9 at most, whatever the range.
    expect(first).toBeLessThan(3000);
    steps.return(undefined as never);
    expect(looks).toBe(first);
  });
});
