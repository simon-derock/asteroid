import { DEGREE_MAS, type Mas, SIGN_MAS, type Sign, signOf, wrapMas } from "../units/angle.ts";

/**
 * How a chart divides a sign.
 * `counted`: equal parts. The first part gets the `nth` sign counted from the sign itself or from
 * Mesham, where 1 means that sign, and each next part moves `step` signs on. `nth` holds one entry
 * for each class of sign and repeats around the circle: two are odd and even; three are movable,
 * fixed and dual; four are fire, earth, air and water.
 * `listed`: the size of each part in degrees and its sign.
 */
type Scheme =
  | {
      readonly kind: "counted";
      readonly parts: number;
      readonly from: "sign" | "mesham";
      readonly nth: readonly number[];
      readonly step: number;
    }
  | { readonly kind: "listed"; readonly odd: readonly Listed[]; readonly even: readonly Listed[] };
type Listed = readonly [degrees: number, sign: number];

// Source: SPEC.md section 7.1.
const SCHEMES = {
  D1: { kind: "counted", parts: 1, from: "sign", nth: [1], step: 1 },
  D2: {
    kind: "listed",
    odd: [
      [15, 5],
      [15, 4],
    ],
    even: [
      [15, 4],
      [15, 5],
    ],
  },
  D3: { kind: "counted", parts: 3, from: "sign", nth: [1], step: 4 },
  D4: { kind: "counted", parts: 4, from: "sign", nth: [1], step: 3 },
  D7: { kind: "counted", parts: 7, from: "sign", nth: [1, 7], step: 1 },
  D9: { kind: "counted", parts: 9, from: "sign", nth: [1, 9, 5], step: 1 },
  D10: { kind: "counted", parts: 10, from: "sign", nth: [1, 9], step: 1 },
  D12: { kind: "counted", parts: 12, from: "sign", nth: [1], step: 1 },
  D16: { kind: "counted", parts: 16, from: "mesham", nth: [1, 5, 9], step: 1 },
  D20: { kind: "counted", parts: 20, from: "mesham", nth: [1, 9, 5], step: 1 },
  D24: { kind: "counted", parts: 24, from: "mesham", nth: [5, 4], step: 1 },
  D27: { kind: "counted", parts: 27, from: "mesham", nth: [1, 4, 7, 10], step: 1 },
  D30: {
    kind: "listed",
    odd: [
      [5, 1],
      [5, 11],
      [8, 9],
      [7, 3],
      [5, 7],
    ],
    even: [
      [5, 2],
      [7, 6],
      [8, 12],
      [5, 10],
      [5, 8],
    ],
  },
  D40: { kind: "counted", parts: 40, from: "mesham", nth: [1, 7], step: 1 },
  D45: { kind: "counted", parts: 45, from: "mesham", nth: [1, 5, 9], step: 1 },
  D60: { kind: "counted", parts: 60, from: "sign", nth: [1], step: 1 },
} as const satisfies Record<string, Scheme>;

/** One of the 16 divisional charts. */
export type Varga = keyof typeof SCHEMES;
export const VARGAS = Object.keys(SCHEMES) as readonly Varga[];

/** `[start, end)` in milliarcseconds. Near Mesham `start` may be below 0 or `end` past one turn. */
export interface Arc {
  readonly start: number;
  readonly end: number;
}

/** The sign that a sidereal longitude takes in a divisional chart. */
export function vargaSign(varga: Varga, longitude: Mas): Sign {
  return partAt(varga, longitude).sign;
}

/**
 * The whole arc around `longitude` over which its sign in the chart stays the same. In D2, D10 and
 * D24 the last part of one sign and the first part of the next can share a sign, so this may be
 * wider than one part.
 */
export function holdingArc(varga: Varga, longitude: Mas): Arc {
  const part = partAt(varga, longitude);
  let { start, end } = part;
  for (;;) {
    const before = partAt(varga, wrapMas(start - 1));
    if (before.sign !== part.sign) break;
    start -= before.end - before.start;
  }
  for (;;) {
    const after = partAt(varga, wrapMas(end));
    if (after.sign !== part.sign) break;
    end += after.end - after.start;
  }
  return { start, end };
}

interface Part extends Arc {
  readonly sign: Sign;
}

function partAt(varga: Varga, longitude: Mas): Part {
  const scheme: Scheme = SCHEMES[varga];
  const index = signOf(longitude) - 1;
  const signStart = index * SIGN_MAS;
  const inSign = longitude - signStart;
  switch (scheme.kind) {
    case "counted": {
      const { parts, from, nth, step } = scheme;
      // The product is at most 60 × 108,000,000, so it is exact.
      const k = Math.floor((inSign * parts) / SIGN_MAS);
      const first = (nth[index % nth.length] ?? Number.NaN) - 1 + (from === "sign" ? index : 0);
      return {
        start: signStart + Math.ceil((k * SIGN_MAS) / parts),
        end: signStart + Math.ceil(((k + 1) * SIGN_MAS) / parts),
        sign: (((first + k * step) % 12) + 1) as Sign,
      };
    }
    case "listed": {
      let start = signStart;
      for (const [degrees, sign] of index % 2 === 0 ? scheme.odd : scheme.even) {
        const end = start + degrees * DEGREE_MAS;
        if (longitude < end) return { start, end, sign: sign as Sign };
        start = end;
      }
      throw new Error(`the parts of ${varga} do not fill a sign`);
    }
  }
}
