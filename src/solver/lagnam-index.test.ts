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
/** Looks for each change in D9: one is the least, and a full search needs about 25. */
const LOOKS = 3.2;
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

describe("what the Lagnam index keeps", () => {
  const D1 = whole("D1");
  const dayAt = (day: number) => sky.range.start + day * DAY;
  const lagnam = lagnamAt(sky, 13, 80);

  function counted(mostChanges?: number, pace = 1) {
    const count = { looks: 0 };
    const { start, end } = sky.range;
    const range = interval(start, utcMs(start + Math.floor((end - start) / pace)));
    const look = (at: number): Mas => lagnam(Math.floor(start + (at - start) * pace) as UtcMs);
    const index = new LagnamIndex(
      (at) => {
        count.looks += 1;
        return look(at);
      },
      range,
      pace,
      mostChanges,
    );
    return { count, index, look };
  }

  it("knows the longitude at the changes of the last days too, without a look", () => {
    const { count, index, look } = counted();
    const { times, end } = index.staysAt("D1", D1, sky.range.end - 1);
    expect(end).toBe(sky.range.end);
    expect(times.length).toBeGreaterThan(2);
    for (const time of Array.from(times).slice(1)) {
      count.looks = 0;
      const known = [index.longitudeAt(time - 1), index.longitudeAt(time)];
      expect(count.looks).toBe(0);
      expect(known).toEqual([look(time - 1), look(time)]);
    }
  });

  it("holds as many whole blocks as fit, the newest ones", () => {
    const { count, index } = counted(1000);
    const blocks = [0, 16, 32, 48, 64, 80, 96, 112];
    const sizes = blocks.map((day) => index.staysAt("D1", D1, dayAt(day)).times.length);
    // Each has 16 days with about 12 changes, so five of them fit.
    expect(Math.min(...sizes) * 6).toBeGreaterThan(1000);
    expect(Math.max(...sizes) * 5).toBeLessThan(1000);
    count.looks = 0;
    for (const day of blocks.slice(-5)) index.staysAt("D1", D1, dayAt(day));
    expect(count.looks).toBe(0);
    index.staysAt("D1", D1, dayAt(blocks.at(-6) as number));
    expect(count.looks).toBeGreaterThan(0);
  });

  it("holds the newest block even when it is larger than the limit", () => {
    const { count, index } = counted(1);
    index.staysAt("D1", D1, dayAt(0));
    index.staysAt("D1", D1, dayAt(20));
    count.looks = 0;
    index.staysAt("D1", D1, dayAt(20));
    expect(count.looks).toBe(0);
  });

  it("holds several divisions of the same days", () => {
    const { count, index } = counted();
    for (const chart of ["D1", "D9", "D10"] as const) index.staysAt(chart, whole(chart), 0);
    count.looks = 0;
    for (const chart of ["D1", "D9", "D10"] as const) index.staysAt(chart, whole(chart), 0);
    expect(count.looks).toBe(0);
  });

  it.each([1, 10])("is right and quick when the sky runs %i times as fast", (pace) => {
    const { count, index, look } = counted(undefined, pace);
    const { times, end } = index.staysAt("D9", whole("D9"), sky.range.start);
    expect(end - sky.range.start).toBe((16 * DAY) / pace);
    expect(count.looks / times.length).toBeLessThan(LOOKS);
    const step = LAGNAM_STEP / pace;
    const slow = staysBetween({ longitudeAt: look, step }, whole("D9"), sky.range.start, end);
    expect(Array.from(times)).toEqual(Array.from(slow.times));
  });

  it("searches when a prediction does not come true", () => {
    // From the fourth turn on, the Lagnam almost stops at 180 degrees, each time a little sooner or
    // later, so neither the time nor the speed of an earlier turn is a help.
    const turn = 86_164_099;
    const circle = 1_296_000_000;
    const near = 0.06;
    const strange = (at: number): Mas => {
      const n = Math.floor(at / turn);
      const u = at / turn - n;
      const stop = n % 2 === 0 ? 0.49 : 0.51;
      const part = (u - stop) / near;
      const edge = stop + Math.sign(part) * near;
      const passed = n < 3 || Math.abs(part) >= 1 ? u : 0.5 + (edge - 0.5) * Math.abs(part) ** 3;
      return (Math.floor(passed * circle) % circle) as Mas;
    };
    const index = new LagnamIndex(strange, interval(utcMs(0), utcMs(40 * DAY)), 1);
    for (const division of [only("D1", 7), D1]) {
      const { times, values, end } = index.staysAt(JSON.stringify(division.values), division, 0);
      const slow = staysBetween({ longitudeAt: strange, step: LAGNAM_STEP }, division, 0, end);
      expect(Array.from(times)).toEqual(Array.from(slow.times));
      expect(Array.from(values)).toEqual(Array.from(slow.values));
      for (const time of Array.from(times).slice(1)) {
        expect(index.longitudeAt(time)).toBe(strange(time));
        expect(index.longitudeAt(time - 1)).toBe(strange(time - 1));
      }
    }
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
