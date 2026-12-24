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
  type LordOf,
  POINTS,
  REFERENCES,
} from "../condition.ts";
import { ASPECTS } from "../tables.ts";

// Random valid conditions of every kind. Tests only.

const body = fc.constantFrom(...BODIES);
const lord: fc.Arbitrary<LordOf> = fc.record({
  lordOf: fc.integer({ min: 1, max: 12 }) as fc.Arbitrary<House>,
});
/** Mostly a planet by its name, and otherwise by a house it rules. */
const orLord = <T>(planet: fc.Arbitrary<T>): fc.Arbitrary<T | LordOf> =>
  fc.oneof({ weight: 3, arbitrary: planet }, { weight: 1, arbitrary: lord });
const planet = fc.constantFrom(...BODIES.filter((b) => b !== "rahu" && b !== "ketu"));
const upTo = (last: number, most: number) =>
  fc.uniqueArray(fc.integer({ min: 1, max: last }), { minLength: 1, maxLength: most });
const signs = upTo(12, 5) as fc.Arbitrary<Sign[]>;
const houses = upTo(12, 5) as fc.Arbitrary<House[]>;

const inSign: fc.Arbitrary<Leaf> = fc.record({
  kind: fc.constant("inSign"),
  body: orLord(fc.constantFrom(...POINTS)),
  chart: fc.constantFrom(...CHARTS),
  signs,
});

const inHouse: fc.Arbitrary<Leaf> = fc
  .record({
    kind: fc.constant("inHouse"),
    body: orLord(body),
    from: fc.constantFrom(...REFERENCES),
    houses,
  })
  .filter((leaf) => leaf.body !== leaf.from);

const together: fc.Arbitrary<Leaf> = fc.record({
  kind: fc.constant("together"),
  bodies: fc
    .uniqueArray(orLord(body), {
      minLength: 2,
      maxLength: 3,
      selector: (one) => JSON.stringify(one),
    })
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

const lordAspects: fc.Arbitrary<Leaf> = fc
  .record(
    {
      kind: fc.constant("aspects"),
      from: orLord(body),
      to: lord,
      by: fc.uniqueArray(fc.constant(7 as House), { minLength: 1 }),
    },
    { requiredKeys: ["kind", "from", "to"] },
  )
  .filter(({ from, to }) => JSON.stringify(from) !== JSON.stringify(to));

const ownsHouse: fc.Arbitrary<Leaf> = fc.record({
  kind: fc.constant("ownsHouse"),
  body: orLord(planet),
  houses,
});

const dignity: fc.Arbitrary<Leaf> = fc.record({
  kind: fc.constant("dignity"),
  body: orLord(planet),
  oneOf: fc.uniqueArray(fc.constantFrom(...DIGNITIES), { minLength: 1 }),
});

const clearOfSun: fc.Arbitrary<Leaf> = fc.record({
  kind: fc.constant("clearOfSun"),
  body: orLord(fc.constantFrom(...BODIES.filter((b) => !["sun", "rahu", "ketu"].includes(b)))),
});

const panchangam: fc.Arbitrary<Leaf> = fc.constantFrom(...LIMBS).chain((limb) =>
  fc.record({
    kind: fc.constant("panchangam"),
    limb: fc.constant(limb),
    oneOf: upTo(LIMB_VALUES[limb], 12),
  }),
);

const starCount: fc.Arbitrary<Leaf> = fc.record({
  kind: fc.constant("starCount"),
  oneOf: upTo(27, 12),
});

const dayPart: fc.Arbitrary<Leaf> = fc.record({
  kind: fc.constant("dayPart"),
  oneOf: upTo(8, 4),
});

const tamilDate: fc.Arbitrary<Leaf> = fc.record({
  kind: fc.constant("tamilDate"),
  month: fc.integer({ min: 1, max: 12 }),
  days: upTo(32, 20),
});

export const anyLeaf: fc.Arbitrary<Leaf> = fc.oneof(
  { weight: 3, arbitrary: inSign },
  { weight: 2, arbitrary: inHouse },
  together,
  aspects,
  lordAspects,
  starCount,
  dayPart,
  tamilDate,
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
