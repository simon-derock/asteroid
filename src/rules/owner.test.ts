import { describe, expect, it } from "vitest";
import { NAKSHATRA_MAS, type Nakshatra, type Pada, SIGN_MAS, wrapMas } from "../units/angle.ts";
import type { Condition } from "./condition.ts";
import { missingInputs } from "./facts.ts";
import { ownerFromMoon, ownerFromNakshatra } from "./owner.ts";

describe("MUH-001 the owner is known by the Moon at birth", () => {
  it("reads both from the Moon, on either side of a border", () => {
    // Karthigai, the 3rd, begins in Mesham and goes on in Rishabam.
    expect(ownerFromMoon(wrapMas(SIGN_MAS - 1))).toEqual({ nakshatra: 3, moonSign: 1 });
    expect(ownerFromMoon(wrapMas(SIGN_MAS))).toEqual({ nakshatra: 3, moonSign: 2 });
  });

  it("does not guess the sign of a nakshatra that lies in two", () => {
    const karthigai = 3 as Nakshatra;
    expect(ownerFromNakshatra(karthigai)).toEqual({ nakshatra: 3 });
    expect(ownerFromNakshatra(karthigai, 1 as Pada)).toEqual({ nakshatra: 3, moonSign: 1 });
    expect(ownerFromNakshatra(karthigai, 2 as Pada)).toEqual({ nakshatra: 3, moonSign: 2 });
    expect(ownerFromNakshatra(4 as Nakshatra)).toEqual({ nakshatra: 4, moonSign: 2 });
  });

  it("agrees with the Moon for every nakshatra and pada", () => {
    for (let i = 0; i < 108; i++) {
      const owner = ownerFromMoon(wrapMas((i * NAKSHATRA_MAS) / 4));
      const nakshatra = (Math.floor(i / 4) + 1) as Nakshatra;
      expect(ownerFromNakshatra(nakshatra, ((i % 4) + 1) as Pada)).toEqual(owner);
    }
  });
});

it("names what is missing before a search starts", () => {
  const count: Condition = { kind: "starCount", oneOf: [2] };
  const eighth: Condition = {
    kind: "inHouse",
    body: "moon",
    from: "birthMoon",
    houses: [8 as never],
  };
  const lord: Condition = { kind: "dignity", body: { lordOf: 9 as never }, oneOf: ["own"] };
  const all: Condition = { kind: "all", of: [count, { kind: "not", of: eighth }, lord] };
  expect(missingInputs(all, {})).toEqual(["place", "nakshatra", "moonSign"]);
  const owner = ownerFromNakshatra(3 as Nakshatra);
  expect(missingInputs(all, { lagnamAt: () => 0, owner })).toEqual(["moonSign"]);
  expect(missingInputs({ kind: "dayPart", oneOf: [1] }, {})).toEqual(["place"]);
  expect(
    missingInputs({ kind: "inSign", body: "sun", chart: "D1", signs: [1 as never] }, {}),
  ).toEqual([]);
});
