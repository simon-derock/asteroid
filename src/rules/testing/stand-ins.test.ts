import { expect, it } from "vitest";
import { SIGN_MAS, type Sign, wrapMas } from "../../units/angle.ts";
import { CHARTS } from "../condition.ts";
import { signIn } from "./stand-ins.ts";

it("the stand-in charts follow the examples worked by hand from SPEC.md section 7.1", () => {
  // Start of each D9 and D10 row for Mesham, Rishabam, Mithunam and Kadagam.
  const starts = { D9: [1, 10, 7, 4], D10: [1, 10, 3, 12] };
  for (const chart of ["D9", "D10"] as const) {
    starts[chart].forEach((expected, index) => {
      expect(signIn(chart, wrapMas(index * SIGN_MAS))).toBe(expected);
    });
  }
  // The last part of Mesham.
  expect(CHARTS.map((chart) => signIn(chart, wrapMas(SIGN_MAS - 1)))).toEqual([
    1, 9, 10,
  ] satisfies number[] as Sign[]);
});
