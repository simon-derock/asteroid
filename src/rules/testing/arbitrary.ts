import * as fc from "fast-check";
import { BODIES } from "../../ephemeris/sky.ts";
import type { House, Sign } from "../../units/angle.ts";
import {
  CHARTS,
  type Condition,
  DIGNITIES,
  type Leaf,
  LIMB_VALUES,
  LIMBS,
  POINTS,
  REFERENCES,
} from "../condition.ts";
import { ASPECTS } from "../tables.ts";

// Random valid conditions of every kind. Tests only.

const body = fc.constantFrom(...BODIES);
const planet = fc.constantFrom(...BODIES.filter((b) => b !== "rahu" && b !== "ketu"));
const upTo = (last: number, most: number) =>
  fc.uniqueArray(fc.integer({ min: 1, max: last }), { minLength: 1, maxLength: most });
const signs = upTo(12, 5) as fc.Arbitrary<Sign[]>;
const houses = upTo(12, 5) as fc.Arbitrary<House[]>;

const inSign: fc.Arbitrary<Leaf> = fc.record({
  kind: fc.constant("inSign"),
  body: fc.constantFrom(...POINTS),
  chart: fc.constantFrom(...CHARTS),
  signs,
});

const inHouse: fc.Arbitrary<Leaf> = fc
  .record({ kind: fc.constant("inHouse"), body, from: fc.constantFrom(...REFERENCES), houses })
  .filter((leaf) => leaf.body !== leaf.from);

const together: fc.Arbitrary<Leaf> = fc.record({
  kind: fc.constant("together"),
  bodies: fc
    .uniqueArray(body, { minLength: 2, maxLength: 3 })
    .filter((bodies) => !(bodies.includes("rahu") && bodies.includes("ketu"))),
});

const aspects: fc.Arbitrary<Leaf> = body.chain((from) =>
  fc.record(
    {
      kind: fc.constant("aspects"),
      from: fc.constant(from),
      to: fc.oneof(
        fc.constantFrom(...BODIES.filter((b) => b !== from)),
        fc.integer({ min: 1, max: 12 }) as fc.Arbitrary<House>,
      ),
      by: fc.uniqueArray(fc.constantFrom(...ASPECTS.values[from]), { minLength: 1 }),
    },
    { requiredKeys: ["kind", "from", "to"] },
  ),
);

const ownsHouse: fc.Arbitrary<Leaf> = fc.record({
  kind: fc.constant("ownsHouse"),
  body: planet,
  houses,
});

const dignity: fc.Arbitrary<Leaf> = fc.record({
  kind: fc.constant("dignity"),
  body: planet,
  oneOf: fc.uniqueArray(fc.constantFrom(...DIGNITIES), { minLength: 1 }),
});

const clearOfSun: fc.Arbitrary<Leaf> = fc.record({
  kind: fc.constant("clearOfSun"),
  body: fc.constantFrom(...BODIES.filter((b) => !["sun", "rahu", "ketu"].includes(b))),
});

const panchangam: fc.Arbitrary<Leaf> = fc.constantFrom(...LIMBS).chain((limb) =>
  fc.record({
    kind: fc.constant("panchangam"),
    limb: fc.constant(limb),
    oneOf: upTo(LIMB_VALUES[limb], 12),
  }),
);

export const anyLeaf: fc.Arbitrary<Leaf> = fc.oneof(
  { weight: 3, arbitrary: inSign },
  { weight: 2, arbitrary: inHouse },
  together,
  aspects,
  ownsHouse,
  dignity,
  clearOfSun,
  panchangam,
);

/** Up to three levels deep, built from `leaf`. */
export function conditionOf(leaf: fc.Arbitrary<Leaf>): fc.Arbitrary<Condition> {
  return fc.letrec<{ condition: Condition }>((tie) => {
    const parts = fc.array(tie("condition"), { minLength: 1, maxLength: 4 });
    return {
      condition: fc.oneof(
        { maxDepth: 3, depthSize: "small" },
        { weight: 3, arbitrary: leaf },
        { weight: 2, arbitrary: fc.record({ kind: fc.constant("all"), of: parts }) },
        { weight: 1, arbitrary: fc.record({ kind: fc.constant("any"), of: parts }) },
        { weight: 1, arbitrary: fc.record({ kind: fc.constant("not"), of: tie("condition") }) },
        {
          weight: 1,
          arbitrary: parts.chain((of) =>
            fc.record({
              kind: fc.constant("atLeast"),
              count: fc.integer({ min: 1, max: of.length }),
              of: fc.constant(of),
            }),
          ),
        },
      ),
    };
  }).condition;
}

export const anyCondition: fc.Arbitrary<Condition> = conditionOf(anyLeaf);
