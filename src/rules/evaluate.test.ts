import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { BODIES, type Body } from "../ephemeris/sky.ts";
import {
  DEGREE_MAS,
  FULL_CIRCLE_MAS,
  type House,
  type Mas,
  SIGN_MAS,
  wrapMas,
} from "../units/angle.ts";
import {
  type Condition,
  LIMBS,
  type Limb,
  type LordOf,
  POINTS,
  type Point,
  partsOf,
} from "./condition.ts";
import { evaluate, type Trace } from "./evaluate.ts";
import { type Moment, momentOf } from "./moment.ts";
import { ownerFromMoon } from "./owner.ts";
import { anyCondition } from "./testing/arbitrary.ts";
import { signIn } from "./testing/stand-ins.ts";

/** Longitudes in degrees; 0 is the start of Mesham. */
function sky(
  degrees: Partial<Record<Body, number>>,
  lagnam = 0,
  limbs: Partial<Record<Limb, number>> = {},
): Moment {
  const longitudes: Partial<Record<Point, Mas>> = Object.fromEntries(
    Object.entries(degrees).map(([body, value]) => [body, wrapMas(value * DEGREE_MAS)]),
  );
  longitudes.lagnam = wrapMas(lagnam * DEGREE_MAS);
  return momentOf({ longitudes, limbs }, signIn);
}

const MAS = 1 / DEGREE_MAS;
const holds = (condition: Condition, moment: Moment): boolean => evaluate(condition, moment).holds;
const houses = (...values: number[]): House[] => values as House[];

describe("RULE-002 a trace shows every condition, its result and the values used", () => {
  it("judges the parts that no longer matter", () => {
    const moment = sky({ jupiter: 95, moon: 5 });
    const trace = evaluate(
      {
        kind: "all",
        of: [
          { kind: "inSign", body: "jupiter", chart: "D1", signs: [1] as never },
          { kind: "inHouse", body: "jupiter", from: "moon", houses: houses(1, 4, 7, 10) },
        ],
      },
      moment,
    );
    expect(trace.holds).toBe(false);
    expect(trace.values).toEqual({ kind: "parts", holding: 1, needed: 2 });
    expect(trace.of.map((part) => [part.holds, part.values])).toEqual([
      [false, { kind: "inSign", longitude: 95 * DEGREE_MAS, sign: 4 }],
      [true, { kind: "inHouse", sign: 4, referenceSign: 1, house: 4 }],
    ]);
  });

  it("gives the values behind every kind of leaf", () => {
    const moment = sky({ sun: 0, mars: 280, moon: 15, saturn: 200 }, 65, { tithi: 11 });
    const values = (condition: Condition) => evaluate(condition, moment).values;
    expect(values({ kind: "together", bodies: ["sun", "moon"] })).toEqual({
      kind: "together",
      signs: [
        { body: "sun", sign: 1 },
        { body: "moon", sign: 1 },
      ],
    });
    // Mars in Magaram: Mesham is the 4th from it.
    expect(values({ kind: "aspects", from: "mars", to: "moon" })).toEqual({
      kind: "aspects",
      fromSign: 10,
      toSign: 1,
      house: 4,
      aspects: [4, 7, 8],
    });
    // Mithunam rises, so the 11th house is Mesham.
    expect(values({ kind: "aspects", from: "mars", to: 11 as House, by: houses(4) })).toEqual({
      kind: "aspects",
      fromSign: 10,
      toSign: 1,
      house: 4,
      aspects: [4],
    });
    expect(values({ kind: "ownsHouse", body: "mars", houses: houses(6) })).toEqual({
      kind: "ownsHouse",
      lagnamSign: 3,
      owned: [11, 6],
    });
    expect(values({ kind: "dignity", body: "saturn", oneOf: ["own"] })).toEqual({
      kind: "dignity",
      sign: 7,
      dignities: ["exalted"],
    });
    expect(values({ kind: "clearOfSun", body: "mars" })).toEqual({
      kind: "clearOfSun",
      distance: 80 * DEGREE_MAS,
      limit: 17 * DEGREE_MAS,
      backward: false,
    });
    expect(values({ kind: "panchangam", limb: "tithi", oneOf: [1] })).toEqual({
      kind: "panchangam",
      value: 11,
    });
  });
});

describe("conditions change exactly at a border", () => {
  it("counts the Lagnam's own sign like that of a planet, in every chart", () => {
    const rising: Condition = {
      kind: "inSign",
      body: "lagnam",
      chart: "D9",
      signs: [2] as never,
    };
    expect(holds(rising, sky({}, 10 / 3 - MAS))).toBe(false);
    expect(holds(rising, sky({}, 10 / 3))).toBe(true);
    expect(holds(rising, sky({}, 20 / 3))).toBe(false);
  });

  it("holds nothing about a limb that has no value there", () => {
    const moment: Moment = { ...sky({}), limb: () => undefined };
    const weekday: Condition = { kind: "panchangam", limb: "vaaram", oneOf: [1, 2, 3, 4, 5, 6, 7] };
    expect(evaluate(weekday, moment)).toMatchObject({ holds: false, values: { value: 0 } });
  });

  it("counts a house from the Lagnam's sign", () => {
    const tenth: Condition = { kind: "inHouse", body: "sun", from: "lagnam", houses: houses(10) };
    expect(holds(tenth, sky({ sun: 270 - MAS }, 5))).toBe(false);
    expect(holds(tenth, sky({ sun: 270 }, 5))).toBe(true);
    expect(holds(tenth, sky({ sun: 300 - MAS }, 30 - MAS))).toBe(true);
    expect(holds(tenth, sky({ sun: 300 }, 5))).toBe(false);
    expect(holds(tenth, sky({ sun: 270 }, 30))).toBe(false);
  });

  it("clears the Sun at the limit itself, on both sides and across 0°", () => {
    const clear: Condition = { kind: "clearOfSun", body: "moon" };
    for (const sun of [0, 5, 180, 355]) {
      expect(holds(clear, sky({ sun, moon: sun + 12 - MAS }))).toBe(false);
      expect(holds(clear, sky({ sun, moon: sun + 12 }))).toBe(true);
      expect(holds(clear, sky({ sun, moon: sun - 12 }))).toBe(true);
      expect(holds(clear, sky({ sun, moon: sun - 12 + MAS }))).toBe(false);
    }
  });

  it("lets Mercury and Venus come nearer the Sun while they move backward", () => {
    for (const [body, forward, backward] of [
      ["mercury", 14, 12],
      ["venus", 10, 8],
    ] as const) {
      const clear = (degrees: number, back: boolean): boolean => {
        const longitudes = { sun: wrapMas(0), [body]: wrapMas(-degrees * DEGREE_MAS) };
        const moment = momentOf({ longitudes, backward: back ? [body] : [] }, signIn);
        return holds({ kind: "clearOfSun", body }, moment);
      };
      expect([clear(forward - MAS, false), clear(forward, false)]).toEqual([false, true]);
      expect([clear(backward - MAS, true), clear(backward, true)]).toEqual([false, true]);
      expect(clear(backward, false)).toBe(false);
    }
  });

  it("names a planet by the house it rules, and changes it when another sign rises", () => {
    const together: Condition = {
      kind: "together",
      bodies: [{ lordOf: 9 }, { lordOf: 10 }] as LordOf[],
    };
    // Mesham rises: Jupiter rules the 9th and Saturn the 10th.
    const moment = sky({ jupiter: 5, saturn: 7, mars: 100, moon: 5, sun: 40 }, 30 - MAS);
    const trace = evaluate(together, moment);
    expect(trace).toMatchObject({
      holds: true,
      condition: { kind: "together", bodies: ["jupiter", "saturn"] },
      lords: [
        { house: 9, planet: "jupiter" },
        { house: 10, planet: "saturn" },
      ],
    });
    // One step later Rishabam rises, and Saturn rules both. One planet is not two together.
    const next = sky({ jupiter: 5, saturn: 7 }, 30);
    expect(evaluate(together, next)).toMatchObject({
      holds: false,
      condition: { bodies: ["saturn", "saturn"] },
    });
  });

  it("counts from the sign of the Moon at birth, and nakshatras from the owner's", () => {
    const owner = ownerFromMoon(wrapMas(8 * SIGN_MAS));
    const moment = momentOf(
      { longitudes: { moon: wrapMas(3 * SIGN_MAS) }, limbs: { nakshatra: 8 }, owner },
      signIn,
    );
    // Dhanusu and Moolam (19) at birth. Kadagam is the 8th sign, Poosam (8) the 17th star.
    const eighth: Condition = {
      kind: "inHouse",
      body: "moon",
      from: "birthMoon",
      houses: houses(8),
    };
    expect(evaluate(eighth, moment)).toMatchObject({ holds: true, values: { house: 8 } });
    expect(evaluate({ kind: "starCount", oneOf: [17] }, moment)).toMatchObject({
      holds: true,
      values: { count: 17 },
    });
  });

  it("aspects by whole signs, with the extra aspects of Mars, Jupiter and Saturn only", () => {
    const expected: Partial<Record<Body, number[]>> = {
      mars: [4, 7, 8],
      jupiter: [5, 7, 9],
      saturn: [3, 7, 10],
    };
    for (const from of BODIES) {
      const to = from === "moon" ? "sun" : "moon";
      const found = Array.from({ length: 12 }, (_, i) => i + 1).filter((house) =>
        holds({ kind: "aspects", from, to }, sky({ [from]: 329, [to]: 300 + (house - 1) * 30 })),
      );
      expect(found, from).toEqual(expected[from] ?? [7]);
    }
  });

  it("judges dignity by sign, where one sign may carry two", () => {
    const mercury = (degrees: number): readonly string[] =>
      (["exalted", "own", "debilitated"] as const).filter((dignity) =>
        holds({ kind: "dignity", body: "mercury", oneOf: [dignity] }, sky({ mercury: degrees })),
      );
    expect(mercury(150 - MAS)).toEqual([]);
    expect(mercury(150)).toEqual(["exalted", "own"]);
    expect(mercury(60)).toEqual(["own"]);
    expect(mercury(330)).toEqual(["debilitated"]);
  });

  it("combines with any, not and at least", () => {
    const inFirst = (body: Body): Condition => ({
      kind: "inSign",
      body,
      chart: "D1",
      signs: [1] as never,
    });
    const of = [inFirst("sun"), inFirst("moon"), inFirst("mars")];
    const two = sky({ sun: 1, moon: 2, mars: 40 });
    expect(holds({ kind: "any", of }, two)).toBe(true);
    expect(holds({ kind: "all", of }, two)).toBe(false);
    expect(holds({ kind: "atLeast", count: 2, of }, two)).toBe(true);
    expect(holds({ kind: "atLeast", count: 3, of }, two)).toBe(false);
    expect(holds({ kind: "not", of: inFirst("mars") }, two)).toBe(true);
    expect(holds({ kind: "not", of: inFirst("sun") }, two)).toBe(false);
  });
});

/** The rules of SPEC.md section 8 again, written a second time without any shared code. */
function judgedAgain(condition: Condition, at: Moment): boolean {
  const sign = (body: Point): number => Math.floor(at.longitude(body) / SIGN_MAS);
  const lagnam = Math.floor(at.longitude("lagnam") / SIGN_MAS);
  const count = (from: number, to: number): number => ((to + 12 - from) % 12) + 1;
  const lords = "mars venus mercury moon sun mercury venus mars jupiter saturn saturn jupiter";
  const owned = (body: Body): number[] =>
    lords.split(" ").flatMap((lord, index) => (lord === body ? [index] : []));
  const highest = { sun: 0, moon: 1, mars: 9, mercury: 5, jupiter: 3, venus: 11, saturn: 6 };
  const limits = { moon: 12, mars: 17, mercury: 14, jupiter: 11, venus: 10, saturn: 15 };
  const extra = { mars: [4, 8], jupiter: [5, 9], saturn: [3, 10] };
  // The planet itself, or the one that rules the sign so many places after the Lagnam's.
  const who = <T extends string>(named: T | LordOf): T | Body =>
    typeof named === "object"
      ? (lords.split(" ")[(lagnam + named.lordOf - 1) % 12] as Body)
      : named;
  const look = <T>(table: Record<string, T>, key: string): T | undefined => table[key];
  switch (condition.kind) {
    case "all":
      return !condition.of.some((part) => !judgedAgain(part, at));
    case "any":
      return condition.of.some((part) => judgedAgain(part, at));
    case "not":
      return !judgedAgain(condition.of, at);
    case "atLeast": {
      let found = 0;
      for (const part of condition.of) found += judgedAgain(part, at) ? 1 : 0;
      return found >= condition.count;
    }
    case "inSign":
      return condition.signs.includes(
        at.signIn(condition.chart, at.longitude(who(condition.body))),
      );
    case "inHouse": {
      const from =
        condition.from === "birthMoon" ? (at.owner.moonSign ?? 0) - 1 : sign(condition.from);
      return condition.houses.some((house) => house === count(from, sign(who(condition.body))));
    }
    case "together": {
      const planets = condition.bodies.map((named) => who(named));
      if (new Set(planets).size < planets.length) return false;
      return new Set(planets.map(sign)).size === 1;
    }
    case "aspects": {
      const target =
        typeof condition.to === "number"
          ? (lagnam + condition.to - 1) % 12
          : sign(who(condition.to));
      const house = count(sign(who(condition.from)), target);
      const cast = house === 7 || (look(extra, who(condition.from))?.includes(house) ?? false);
      return cast && (condition.by?.some((by) => by === house) ?? true);
    }
    case "ownsHouse":
      return owned(who(condition.body)).some((s) =>
        condition.houses.some((house) => house === count(lagnam, s)),
      );
    case "dignity": {
      const planet = who(condition.body);
      const s = sign(planet);
      const top = look(highest, planet) ?? -1;
      return condition.oneOf.some((dignity) => {
        if (dignity === "own") return owned(planet).includes(s);
        return s === (dignity === "exalted" ? top : (top + 6) % 12);
      });
    }
    case "clearOfSun": {
      const planet = who(condition.body);
      if (planet === "sun") return true;
      const gap = Math.abs(at.longitude(planet) - at.longitude("sun"));
      const back = at.isBackward(planet) ? { mercury: 12, venus: 8 } : {};
      const limit = (look(back, planet) ?? look(limits, planet) ?? 0) * DEGREE_MAS;
      return Math.min(gap, FULL_CIRCLE_MAS - gap) >= limit;
    }
    case "panchangam":
      return condition.oneOf.includes(at.limb(condition.limb) ?? 0);
    case "starCount": {
      let steps = 1;
      let star: number = at.owner.nakshatra ?? 0;
      for (; star !== at.limb("nakshatra"); steps++) star = star === 27 ? 1 : star + 1;
      return condition.oneOf.includes(steps);
    }
    case "dayPart":
      return condition.oneOf.some((part) => part === at.dayPart());
    case "tamilDate": {
      const { month, day } = at.tamilDate() ?? { month: 0, day: 0 };
      return month === condition.month && condition.days.includes(day);
    }
  }
}

const anyMoment: fc.Arbitrary<Moment> = fc
  .record({
    longitudes: fc.tuple(...POINTS.map(() => fc.integer({ min: 0, max: FULL_CIRCLE_MAS - 1 }))),
    limbs: fc.tuple(...LIMBS.map(() => fc.integer({ min: 1, max: 7 }))),
    backward: fc.subarray([...BODIES]),
    birth: fc.integer({ min: 0, max: FULL_CIRCLE_MAS - 1 }),
    dayPart: fc.integer({ min: 0, max: 8 }),
    tamilDate: fc.record({
      month: fc.integer({ min: 1, max: 12 }),
      day: fc.integer({ min: 1, max: 32 }),
    }),
  })
  .map(({ longitudes, limbs, backward, birth, dayPart, tamilDate }) =>
    momentOf(
      {
        longitudes: Object.fromEntries(POINTS.map((b, i) => [b, wrapMas(longitudes[i] as number)])),
        backward,
        owner: ownerFromMoon(wrapMas(birth)),
        dayPart,
        tamilDate,
        limbs: Object.fromEntries(LIMBS.map((limb, i) => [limb, limbs[i] as number])),
      },
      signIn,
    ),
  );

function everyPart(condition: Condition): readonly Condition[] {
  return [condition, ...partsOf(condition).flatMap(everyPart)];
}

function everyTrace(trace: Trace): readonly Trace[] {
  return [trace, ...trace.of.flatMap(everyTrace)];
}

it("RULE-002 every condition in a random trace agrees with a second, separate reading", async () => {
  await fc.assert(
    fc.property(anyCondition, anyMoment, (condition, moment) => {
      const whole = evaluate(condition, moment);
      const asked = everyPart(condition);
      expect(everyTrace(whole).map((trace) => trace.holds)).toEqual(
        asked.map((part) => judgedAgain(part, moment)),
      );
      expect(everyTrace(whole).map((trace) => trace.condition.kind)).toEqual(
        asked.map((part) => part.kind),
      );
      // A trace names planets, never lords, and still says the same.
      for (const trace of everyTrace(whole)) {
        expect(trace.holds).toBe(judgedAgain(trace.condition, moment));
      }
    }),
    { numRuns: 2000 },
  );
});
