import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  arcFrom,
  FULL_CIRCLE_MAS,
  house,
  houseFrom,
  NAKSHATRA_MAS,
  nakshatraOf,
  PADA_MAS,
  padaOf,
  SIGN_MAS,
  sign,
  signOf,
  wrapMas,
} from "./angle.ts";

describe("NUM-001 whole milliarcseconds", () => {
  it("wraps any angle into one turn and keeps the direction", async () => {
    await fc.assert(
      fc.property(fc.integer({ min: -4e12, max: 4e12 }), (value) => {
        const wrapped = wrapMas(value);
        expect(wrapped).toBeGreaterThanOrEqual(0);
        expect(wrapped).toBeLessThan(FULL_CIRCLE_MAS);
        expect(Math.abs((value - wrapped) % FULL_CIRCLE_MAS)).toBe(0);
      }),
    );
  });

  it("rounds down, so a planet just short of a border stays before it", () => {
    expect(wrapMas(SIGN_MAS - 0.001)).toBe(SIGN_MAS - 1);
    expect(wrapMas(-0.5)).toBe(FULL_CIRCLE_MAS - 1);
  });

  it("refuses values that are not angles", () => {
    expect(() => wrapMas(Number.NaN)).toThrow(RangeError);
    expect(() => wrapMas(Number.POSITIVE_INFINITY)).toThrow(RangeError);
  });

  it("measures forward across the end of Meenam", () => {
    expect(arcFrom(wrapMas(FULL_CIRCLE_MAS - 5), wrapMas(7))).toBe(12);
  });
});

describe("NUM-002 a border belongs to the part it starts", () => {
  it.each([
    ["sign", SIGN_MAS, 12, signOf],
    ["nakshatra", NAKSHATRA_MAS, 27, nakshatraOf],
  ] as const)("holds for every %s", (_, size, count, partOf) => {
    for (let part = 1; part <= count; part++) {
      const start = (part - 1) * size;
      expect(partOf(wrapMas(start - 1))).toBe(part === 1 ? count : part - 1);
      expect(partOf(wrapMas(start))).toBe(part);
      expect(partOf(wrapMas(start + size - 1))).toBe(part);
    }
  });

  it("holds for all 108 padas", () => {
    for (let i = 0; i < 108; i++) {
      expect(padaOf(wrapMas(i * PADA_MAS))).toBe((i % 4) + 1);
      expect(padaOf(wrapMas((i + 1) * PADA_MAS - 1))).toBe((i % 4) + 1);
    }
  });
});

describe("whole-sign houses", () => {
  it("counts the reference sign as house 1 and goes around", () => {
    expect(houseFrom(sign(11), sign(11))).toBe(1);
    expect(houseFrom(sign(11), sign(1))).toBe(3);
    expect(houseFrom(sign(1), sign(12))).toBe(12);
  });

  it.each([0, 13, 1.5, Number.NaN])("refuses %s as a sign or house", (value) => {
    expect(() => sign(value)).toThrow(RangeError);
    expect(() => house(value)).toThrow(RangeError);
  });
});
