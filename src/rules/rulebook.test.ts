import { globSync, readFileSync } from "node:fs";
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { vargaSign } from "../chart/index.ts";
import { FULL_CIRCLE_MAS, type Mas, SIGN_MAS } from "../units/angle.ts";
import {
  type Arrangement,
  checkExamples,
  evaluate,
  momentOf,
  POINTS,
  type Point,
  parseCondition,
  parseRulebook,
  type Rule,
  rulesForUsers,
} from "./index.ts";

// The real rule files, read as the app reads them. They are data, so no code is imported.

const read = (file: string): unknown => JSON.parse(readFileSync(file, "utf8"));
const files = globSync("rulebook/{yogas,opening}/*.json").sort();
const parsed = parseRulebook(files.map(read));
const rules: readonly Rule[] = parsed.ok ? parsed.value : [];

describe("the rulebook", () => {
  it("RULE-001 RULE-003 RULE-006 is accepted without a single problem", () => {
    expect(parsed.ok ? [] : parsed.problems).toEqual([]);
    expect(rules.length).toBeGreaterThanOrEqual(56);
  });

  it.each(rules.map((rule) => [rule.id, rule] as const))("RULE-004 proves %s", (_, rule) => {
    expect(checkExamples(rule, vargaSign)).toEqual([]);
  });

  it("RULE-005 shows users approved rules only", () => {
    const approved = rules.filter(({ status }) => status === "approved").length;
    expect(rulesForUsers(rules)).toHaveLength(approved);
  });
});

/** Planets anywhere, or crowded into three signs, where they often meet. */
const anyLongitudes: fc.Arbitrary<readonly number[]> = fc.oneof(
  fc.tuple(...POINTS.map(() => fc.integer({ min: 0, max: FULL_CIRCLE_MAS - 1 }))),
  fc
    .uniqueArray(fc.nat({ max: 11 }), { minLength: 3, maxLength: 3 })
    .chain((signs) =>
      fc.tuple(
        ...POINTS.map(() =>
          fc
            .tuple(fc.constantFrom(...signs), fc.nat({ max: SIGN_MAS - 1 }))
            .map(([sign, rest]) => sign * SIGN_MAS + rest),
        ),
      ),
    ),
);

// Before the language could name a lord, eight rules listed every pair of planets.
describe("RULE-001 the rules that name lords say what their pair-by-pair forms said", () => {
  const before = Object.entries(read("rulebook/testing/pair-by-pair.json") as object);

  it.each(before)("%s, on 20,000 random charts", async (id, data) => {
    const old = parseCondition(data);
    const now = rules.find((rule) => rule.id === id)?.when;
    if (!old.ok || now === undefined) throw new Error(`cannot compare ${id}`);
    let matches = 0;
    await fc.assert(
      fc.property(anyLongitudes, (all) => {
        const longitudes: Partial<Record<Point, Mas>> = Object.fromEntries(
          POINTS.map((point, i) => [point, all[i] as Mas]),
        );
        const moment = momentOf({ longitudes } satisfies Arrangement, vargaSign);
        const expected = evaluate(old.value, moment).holds;
        if (expected) matches += 1;
        expect(evaluate(now, moment).holds).toBe(expected);
      }),
      { numRuns: 20_000, seed: 20261224, endOnFailure: true },
    );
    // Agreeing only on "no" would prove little.
    expect(matches).toBeGreaterThan(10);
  });

  it("covers all eight", () => expect(before).toHaveLength(8));
});
