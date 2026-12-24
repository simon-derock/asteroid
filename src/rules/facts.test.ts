import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { Sign } from "../units/angle.ts";
import type { Condition, Leaf } from "./condition.ts";
import { type Fact, isPlain, leafTest, needsPlace, withPlanets } from "./facts.ts";
import { anyLeaf } from "./testing/arbitrary.ts";

const aSign = fc.integer({ min: 1, max: 12 }).map((n) => n as Sign);
const isLagnam = (fact: Fact) => fact.kind === "sign" && fact.body === "lagnam";

/** Any value that a fact can have. The same fact always has the same one. */
function valueIn(sky: readonly number[], lagnam: Sign, fact: Fact): number {
  if (isLagnam(fact) && fact.kind === "sign" && fact.chart === "D1") return lagnam;
  const text = JSON.stringify(fact);
  const at = [...text].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) % 9973, 7);
  const drawn = sky[at % sky.length] ?? 0;
  if (fact.kind === "sunBand") return drawn % 3;
  if (fact.kind === "backward") return drawn % 2;
  return (drawn % 12) + 1;
}

function judged(leaf: Leaf, sky: readonly number[], lagnam: Sign) {
  const test = leafTest(leaf);
  const value = test.valueOf(test.facts.map((fact) => valueIn(sky, lagnam, fact)));
  return { value, holds: test.accepts[value] === true };
}

const withLord = anyLeaf.filter((leaf) => !isPlain(leaf));
const aSky = fc.array(fc.nat({ max: 5000 }), { minLength: 97, maxLength: 97 });

describe("RULE-001 a condition about the lord of a house", () => {
  it("is the condition about the planet that rules it for the Lagnam", async () => {
    await fc.assert(
      fc.property(withLord, aSky, aSign, (leaf, sky, lagnam) => {
        const [lord, planet] = [leaf, withPlanets(leaf, lagnam)].map((one) =>
          judged(one, sky, lagnam),
        );
        expect(lord?.holds).toBe(planet?.holds);
        // The sign or the house that was seen is told to the user, so it has to be the same too.
        if (leaf.kind === "inSign" || leaf.kind === "inHouse") {
          expect(lord?.value).toBe(planet?.value);
        }
      }),
      { numRuns: 3000 },
    );
  });

  it("asks for each fact once, and for the Lagnam first", async () => {
    await fc.assert(
      fc.property(withLord, (leaf) => {
        const { facts } = leafTest(leaf);
        expect(facts[0]).toEqual({ kind: "sign", body: "lagnam", chart: "D1" });
        expect(new Set(facts.map((fact) => JSON.stringify(fact))).size).toBe(facts.length);
      }),
    );
  });

  it("leaves nothing but planets, and makes them once", async () => {
    await fc.assert(
      fc.property(anyLeaf, aSign, (leaf, lagnam) => {
        const plain = withPlanets(leaf, lagnam);
        expect(isPlain(plain)).toBe(true);
        expect(withPlanets(leaf, lagnam)).toBe(plain);
      }),
    );
  });
});

it("SOLVE-005 only the weekday, among the limbs, needs a place", () => {
  const limb = (name: "vaaram" | "tithi" | "nakshatra"): Condition => ({
    kind: "panchangam",
    limb: name,
    oneOf: [1],
  });
  expect(["vaaram", "tithi", "nakshatra"].map((name) => needsPlace(limb(name as "tithi")))).toEqual(
    [true, false, false],
  );
});
