import { expect, it } from "vitest";
import { FULL_CIRCLE_MAS } from "../units/angle.ts";
import { wrapExact } from "./angles.ts";

it("NUM-001 an angle just below 0° or 360° never rounds up to a full circle", () => {
  for (const value of [-1e-3, -1e-7, -1e-12, FULL_CIRCLE_MAS - 1e-6]) {
    const wrapped = wrapExact(value);
    expect(Math.floor(wrapped)).toBe(FULL_CIRCLE_MAS - 1);
    expect(wrapped).toBeLessThan(FULL_CIRCLE_MAS);
  }
});

it("NUM-001 wrapping keeps the fraction to a millionth of a milliarcsecond", () => {
  expect(wrapExact(FULL_CIRCLE_MAS + 5.75)).toBe(5.75);
  expect(wrapExact(-2 * FULL_CIRCLE_MAS + 0.3)).toBeCloseTo(0.3, 5);
  expect(wrapExact(0)).toBe(0);
});
