import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { syntheticSky } from "../../tests/support/synthetic-sky.ts";
import { BODIES, type Body, type Sky } from "../ephemeris/sky.ts";
import { FULL_CIRCLE_MAS, SIGN_MAS, type Sign, wrapMas } from "../units/angle.ts";
import { type UtcMs, utcMs } from "../units/instant.ts";
import { type Place, place } from "../units/place.ts";
import { lagnamAt } from "./lagnam.ts";
import { bodyStay, lagnamStay, type Stay } from "./stay.ts";
import { VARGAS, type Varga, vargaSign } from "./varga.ts";

const sky = syntheticSky();
const CHENNAI = place(13.0827, 80.2707);
const SECOND = 1000;
const DAY = 86_400_000;

const anyInstant = fc
  .integer({ min: Date.UTC(1905, 0, 1), max: Date.UTC(2095, 0, 1) })
  .map((ms) => utcMs(ms));
const anyBody = fc.constantFrom(...BODIES);
const anyVarga = fc.constantFrom(...VARGAS);

/** The slow, obvious check: right at both edges to the millisecond, and unbroken in between. */
function expectWholeStay(stay: Stay, signAt: (t: UtcMs) => Sign, stepMs: number): void {
  const { sign, from, until } = stay;
  expect(from.kind).toBe("changes");
  expect(until.kind).toBe("changes");
  expect(signAt(utcMs(from.at - 1))).not.toBe(sign);
  expect(signAt(until.at)).not.toBe(sign);
  expect(signAt(utcMs(until.at - 1))).toBe(sign);
  let broken = 0;
  for (let t: number = from.at; t < until.at; t += stepMs) {
    if (signAt(utcMs(t)) !== sign) broken++;
  }
  expect(broken).toBe(0);
}

const bodySign = (from: Sky, body: Body, varga: Varga) => (t: UtcMs) =>
  vargaSign(varga, from.siderealLongitude(body, t));

const lagnamSign = (where: Place, varga: Varga) => (t: UtcMs) => {
  const lagnam = lagnamAt(sky, where, t);
  if (lagnam.kind === "polar") throw new Error("expected a Lagnam");
  return vargaSign(varga, lagnam.longitude);
};

function risingStay(where: Place, varga: Varga, at: UtcMs): Stay {
  const result = lagnamStay(sky, where, varga, at);
  if (result.kind === "polar") throw new Error("expected a Lagnam");
  return result.stay;
}

/** The synthetic sky with every body moved by hand. Longitudes may leave [0, one turn). */
function skyWith(longitude: (t: number) => number): Sky {
  const exact = (_: Body, t: UtcMs): number => {
    const value = longitude(t) % FULL_CIRCLE_MAS;
    const wrapped = value < 0 ? value + FULL_CIRCLE_MAS : value;
    return wrapped < FULL_CIRCLE_MAS ? wrapped : 0;
  };
  return {
    ...sky,
    exactSiderealLongitude: exact,
    siderealLongitude: (body, t) => wrapMas(exact(body, t)),
  };
}

describe("CHART-004 how long the Lagnam holds", () => {
  it("finds both edges to the millisecond, checked against every second in between", async () => {
    await fc.assert(
      fc.property(
        anyInstant,
        fc.constantFrom<Varga>("D1", "D9", "D10", "D60"),
        // The polar circle of this sky is at 66.5608°, and close to it the Lagnam races.
        fc.oneof(
          fc.double({ min: -66, max: 66, noNaN: true }),
          fc.constantFrom(-66.559, 66.5, 66.559),
        ),
        fc.double({ min: -180, max: 180, noNaN: true }),
        (at, varga, latitude, longitude) => {
          const where = place(latitude, longitude);
          const stay = risingStay(where, varga, at);
          expect(stay.from.at).toBeLessThanOrEqual(at);
          expect(stay.until.at).toBeGreaterThan(at);
          expectWholeStay(stay, lagnamSign(where, varga), SECOND);
        },
      ),
      { numRuns: 100 },
    );
  });

  it.each(VARGAS)("passes from one %s stay to the next without a gap for a whole day", (varga) => {
    const start = utcMs(Date.UTC(2026, 11, 24));
    let stay = risingStay(CHENNAI, varga, start);
    while (stay.until.at < start + DAY) {
      const next = risingStay(CHENNAI, varga, stay.until.at);
      expect(next.from.at).toBe(stay.until.at);
      expect(next.sign).not.toBe(stay.sign);
      stay = next;
    }
  });

  it("says so inside the polar circle", () => {
    expect(lagnamStay(sky, place(70, 25), "D1", utcMs(0))).toEqual({ kind: "polar" });
  });

  it("says when the positions end before the stay does", () => {
    const first = risingStay(CHENNAI, "D1", sky.range.start);
    expect(first.from).toEqual({ kind: "rangeEnds", at: sky.range.start });
    expect(first.until.kind).toBe("changes");
    const last = risingStay(CHENNAI, "D1", utcMs(sky.range.end - 1));
    expect(last.until).toEqual({ kind: "rangeEnds", at: sky.range.end });
    expect(last.from.kind).toBe("changes");
  });
});

describe("CHART-004 how long a body holds", () => {
  it("finds both edges to the millisecond, for any body in any chart", async () => {
    await fc.assert(
      fc.property(anyInstant, anyBody, anyVarga, (at, body, varga) => {
        const stay = bodyStay(sky, body, varga, at);
        expect(stay.from.at).toBeLessThanOrEqual(at);
        expect(stay.until.at).toBeGreaterThan(at);
        const length = stay.until.at - stay.from.at;
        expectWholeStay(stay, bodySign(sky, body, varga), Math.ceil(length / 5000));
      }),
      { numRuns: 300 },
    );
  });

  it("ends a stay on the side it began when a planet turns back", () => {
    let turnedBack = 0;
    let at = utcMs(Date.UTC(2000, 0, 1));
    while (at < Date.UTC(2010, 0, 1)) {
      const { from, until } = bodyStay(sky, "jupiter", "D9", at);
      const sign = bodySign(sky, "jupiter", "D9");
      if (sign(utcMs(from.at - 1)) === sign(until.at)) turnedBack++;
      at = until.at;
    }
    expect(turnedBack).toBeGreaterThan(0);
  });

  it("finds an exit however short, when a planet turns back just past a border", async () => {
    const turn = Date.UTC(2026, 5, 1);
    await fc.assert(
      fc.property(
        fc.nat(11),
        // How long the body is outside, and how long before that it is first looked at, in ms.
        fc.integer({ min: 200, max: 3_600_000 }),
        fc.integer({ min: 4_000_000, max: 3 * DAY }),
        fc.double({ min: 0.001, max: 0.6, noNaN: true }),
        fc.constantFrom(1, -1),
        (index, outsideMs, lead, degreesPerDay2, side) => {
          const curve = (degreesPerDay2 * 3_600_000) / DAY ** 2 / 2;
          const border = index * SIGN_MAS;
          // A forward peak just past the border, or a backward dip just before it.
          const peeking = skyWith(
            (t) => border + side * curve * ((outsideMs / 2) ** 2 - (t - turn) ** 2),
          );
          const inside = bodySign(peeking, "saturn", "D1")(utcMs(turn - lead));
          const isOut = (t: number): boolean =>
            bodySign(peeking, "saturn", "D1")(utcMs(t)) !== inside;

          // Within about a second of the crossing the last digit of the longitude may decide.
          let start = Math.floor(turn - outsideMs / 2) - 1100;
          while (start < turn && !isOut(start)) start++;
          fc.pre(isOut(start)); // A very slow and short peek can vanish in that digit.
          expect(bodyStay(peeking, "saturn", "D1", utcMs(turn - lead)).until).toEqual({
            kind: "changes",
            at: start,
          });

          let end = Math.ceil(turn + outsideMs / 2) + 1100;
          while (!isOut(end - 1)) end--;
          expect(bodyStay(peeking, "saturn", "D1", utcMs(turn + lead)).from).toEqual({
            kind: "changes",
            at: end,
          });
        },
      ),
      { numRuns: 200 },
    );
  });

  it("misses no exit of a minute or more when the data itself jumps by 0.2 arcseconds", async () => {
    // Twice EPH-002: the error can go from one end of the allowed range to the other.
    const jump = Date.UTC(2026, 5, 1);
    const turning = (t: number): number => 1800 * ((t - jump) / DAY) ** 2;
    await fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 198 }),
        fc.integer({ min: 60_001, max: 1_800_000 }),
        fc.integer({ min: 1, max: 6 * 3_600_000 }),
        (roomMas, outsideMs, lead) => {
          const jumpy = skyWith(
            (t) => SIGN_MAS - roomMas - turning(t) + (t >= jump && t < jump + outsideMs ? 200 : 0),
          );
          const before = bodyStay(jumpy, "saturn", "D1", utcMs(jump - lead));
          expect(before.until).toEqual({ kind: "changes", at: jump });
          const after = bodyStay(jumpy, "saturn", "D1", utcMs(jump + outsideMs + lead));
          expect(after.from).toEqual({ kind: "changes", at: jump + outsideMs });
        },
      ),
    );
  });

  it("holds across a sign border where D10 gives both sides the same sign", () => {
    const steady = skyWith((t) => SIGN_MAS + (t * SIGN_MAS) / (30 * DAY));
    expect(bodyStay(steady, "sun", "D10", utcMs(0))).toEqual({
      sign: 10,
      from: { kind: "changes", at: -3 * DAY },
      until: { kind: "changes", at: 3 * DAY },
    });
  });

  it("says when the positions end before the stay does", () => {
    const still = skyWith(() => SIGN_MAS / 2);
    expect(bodyStay(still, "saturn", "D1", utcMs(0))).toEqual({
      sign: 1,
      from: { kind: "rangeEnds", at: sky.range.start },
      until: { kind: "rangeEnds", at: sky.range.end },
    });
  });

  it("asks the sky for at most a few thousand positions, even near a turning point", () => {
    let asked = 0;
    const counting: Sky = {
      ...sky,
      exactSiderealLongitude: (body, t) => {
        asked++;
        return sky.exactSiderealLongitude(body, t);
      },
    };
    for (const varga of ["D1", "D9", "D60"] as const) {
      for (const body of BODIES) {
        for (let i = 0; i < 400; i++) {
          asked = 0;
          bodyStay(counting, body, varga, utcMs(Date.UTC(1910, 0, 1) + i * 170 * DAY + i * SECOND));
          expect(asked).toBeLessThan(5000);
        }
      }
    }
  });
});
