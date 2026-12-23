import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { DEGREE_MAS, FULL_CIRCLE_MAS, PADA_MAS, SIGN_MAS, wrapMas } from "../units/angle.ts";
import { holdingArc, VARGAS, type Varga, vargaSign } from "./varga.ts";

// SPEC.md section 7.1 written out by hand: the sign of the first part for Mesham to Meenam, and how
// many signs each next part moves on. It is typed separately from the scheme in varga.ts.
type Row = readonly [parts: number, step: number, starts: readonly number[]];
const EQUAL: Readonly<Record<Exclude<Varga, "D2" | "D30">, Row>> = {
  D1: [1, 0, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]],
  D3: [3, 4, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]],
  D4: [4, 3, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]],
  D7: [7, 1, [1, 8, 3, 10, 5, 12, 7, 2, 9, 4, 11, 6]],
  D9: [9, 1, [1, 10, 7, 4, 1, 10, 7, 4, 1, 10, 7, 4]],
  D10: [10, 1, [1, 10, 3, 12, 5, 2, 7, 4, 9, 6, 11, 8]],
  D12: [12, 1, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]],
  D16: [16, 1, [1, 5, 9, 1, 5, 9, 1, 5, 9, 1, 5, 9]],
  D20: [20, 1, [1, 9, 5, 1, 9, 5, 1, 9, 5, 1, 9, 5]],
  D24: [24, 1, [5, 4, 5, 4, 5, 4, 5, 4, 5, 4, 5, 4]],
  D27: [27, 1, [1, 4, 7, 10, 1, 4, 7, 10, 1, 4, 7, 10]],
  D40: [40, 1, [1, 7, 1, 7, 1, 7, 1, 7, 1, 7, 1, 7]],
  D45: [45, 1, [1, 5, 9, 1, 5, 9, 1, 5, 9, 1, 5, 9]],
  D60: [60, 1, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]],
};
// Where each part ends, in degrees, and its sign.
const UNEQUAL = {
  D2: {
    odd: [
      [15, 5],
      [30, 4],
    ],
    even: [
      [15, 4],
      [30, 5],
    ],
  },
  D30: {
    odd: [
      [5, 1],
      [10, 11],
      [18, 9],
      [25, 3],
      [30, 7],
    ],
    even: [
      [5, 2],
      [12, 6],
      [20, 12],
      [25, 10],
      [30, 8],
    ],
  },
} as const;

interface Part {
  readonly start: number;
  readonly end: number;
  readonly sign: number;
}

/** Every part of a chart around the whole circle, with borders from exact integer division. */
function partsOf(varga: Varga): Part[] {
  const parts: Part[] = [];
  for (let index = 0; index < 12; index++) {
    const from = index * SIGN_MAS;
    if (varga === "D2" || varga === "D30") {
      let start = from;
      for (const [endDegree, sign] of UNEQUAL[varga][index % 2 === 0 ? "odd" : "even"]) {
        const end = from + endDegree * DEGREE_MAS;
        parts.push({ start, end, sign });
        start = end;
      }
      continue;
    }
    const [count, step, starts] = EQUAL[varga];
    // The first whole milliarcsecond at or after k/count of a sign.
    const border = (k: number): number =>
      from + Number((BigInt(k) * BigInt(SIGN_MAS) + BigInt(count - 1)) / BigInt(count));
    for (let k = 0; k < count; k++) {
      const sign = (((starts[index] ?? Number.NaN) - 1 + k * step) % 12) + 1;
      parts.push({ start: border(k), end: border(k + 1), sign });
    }
  }
  return parts;
}

const longitude = fc.integer({ min: 0, max: FULL_CIRCLE_MAS - 1 }).map(wrapMas);

describe("VARGA-001 the 16 divisional charts", () => {
  it("offers exactly the charts of the specification", () => {
    expect(VARGAS).toEqual("D1 D2 D3 D4 D7 D9 D10 D12 D16 D20 D24 D27 D30 D40 D45 D60".split(" "));
  });

  it.each(VARGAS)("NUM-002 puts every border of %s in the part it starts", (varga) => {
    const parts = partsOf(varga);
    parts.forEach((part, i) => {
      const before = parts.at(i - 1);
      expect(vargaSign(varga, wrapMas(part.start - 1))).toBe(before?.sign);
      expect(vargaSign(varga, wrapMas(part.start))).toBe(part.sign);
      expect(vargaSign(varga, wrapMas(part.start + 1))).toBe(part.sign);
      expect(vargaSign(varga, wrapMas(part.end - 1))).toBe(part.sign);
    });
  });

  it("counts D9 continuously from Mesham, one sign for each pada", async () => {
    await fc.assert(
      fc.property(longitude, (at) => {
        expect(vargaSign("D9", at)).toBe((Math.floor(at / PADA_MAS) % 12) + 1);
      }),
    );
  });

  it.each([
    ["D9", 9],
    ["D10", 10],
  ] as const)(
    "BOARD-006 allows from one D1 sign exactly the right number of %s signs",
    (varga, count) => {
      for (let index = 0; index < 12; index++) {
        const reached = new Set<number>();
        for (let k = 0; k < 900; k++) {
          reached.add(vargaSign(varga, wrapMas(index * SIGN_MAS + (k * SIGN_MAS) / 900)));
        }
        expect(reached.size).toBe(count);
      }
    },
  );

  it("divides every sign of D30 into five parts that add up to 30 degrees", () => {
    for (let index = 0; index < 12; index++) {
      let at = index * SIGN_MAS;
      const sizes: number[] = [];
      while (at < (index + 1) * SIGN_MAS) {
        const { end } = holdingArc("D30", wrapMas(at));
        sizes.push((end - at) / DEGREE_MAS);
        at = end;
      }
      expect(sizes).toEqual(index % 2 === 0 ? [5, 5, 8, 7, 5] : [5, 7, 8, 5, 5]);
      expect(at).toBe((index + 1) * SIGN_MAS);
    }
  });
});

describe("CHART-004 the arc over which a divisional sign holds", () => {
  it.each(VARGAS)("joins neighbouring parts of %s that share a sign", (varga) => {
    const parts = partsOf(varga);
    parts.forEach((part, i) => {
      const joinsBefore = parts.at(i - 1)?.sign === part.sign;
      const joinsAfter = parts[(i + 1) % parts.length]?.sign === part.sign;
      for (const at of [part.start, part.end - 1]) {
        const arc = holdingArc(varga, wrapMas(at));
        const before = parts.at(i - 1);
        const after = parts[(i + 1) % parts.length];
        const size = (p: Part | undefined): number => (p ? p.end - p.start : Number.NaN);
        expect(arc.start).toBe(part.start - (joinsBefore ? size(before) : 0));
        expect(arc.end).toBe(part.end + (joinsAfter ? size(after) : 0));
      }
    });
  });

  it("joins D10 across the border of Mesham and Rishabam, which are both Magaram there", () => {
    expect(holdingArc("D10", wrapMas(SIGN_MAS))).toEqual({
      start: 27 * DEGREE_MAS,
      end: 33 * DEGREE_MAS,
    });
  });
});
