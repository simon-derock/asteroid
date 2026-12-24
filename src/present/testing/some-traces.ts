import * as fc from "fast-check";
import type { AskedCondition, JudgedCondition, SeenValues } from "../reasons.ts";
import type { SkyFact } from "../sky-facts.ts";

/** One condition with what was seen, and the fact that may be told when it holds. */
export interface SampleLeaf {
  readonly condition: AskedCondition;
  readonly values: SeenValues;
  readonly tells?: SkyFact;
}

export const LEAVES: readonly SampleLeaf[] = [
  {
    condition: { kind: "inSign", body: "lagnam", chart: "D1" },
    values: { kind: "inSign", sign: 7 },
    tells: { kind: "inSign", piece: "lagnam", chart: "D1", sign: 7 },
  },
  {
    condition: { kind: "inSign", body: "venus", chart: "D9" },
    values: { kind: "inSign", sign: 2 },
    tells: { kind: "inSign", piece: "venus", chart: "D9", sign: 2 },
  },
  {
    condition: { kind: "inHouse", body: "jupiter", from: "moon" },
    values: { kind: "inHouse", house: 4 },
    tells: { kind: "inHouse", body: "jupiter", from: "moon", house: 4 },
  },
  {
    condition: { kind: "together", bodies: ["sun", "mercury"] },
    values: { kind: "together", signs: [{ sign: 10 }, { sign: 10 }] },
    tells: { kind: "together", bodies: ["sun", "mercury"], chart: "D1", sign: 10 },
  },
  {
    condition: { kind: "aspects", from: "jupiter", to: "moon" },
    values: { kind: "aspects" },
    tells: { kind: "aspectsBody", from: "jupiter", to: "moon" },
  },
  {
    condition: { kind: "aspects", from: "saturn", to: 10 },
    values: { kind: "aspects" },
    tells: { kind: "aspectsHouse", from: "saturn", house: 10 },
  },
  {
    condition: { kind: "ownsHouse", body: "venus", houses: [1, 5, 9] },
    values: { kind: "ownsHouse", owned: [1, 8] },
    tells: { kind: "ownsHouse", body: "venus", houses: [1] },
  },
  {
    condition: { kind: "dignity", body: "mercury", oneOf: ["exalted", "own"] },
    values: { kind: "dignity", sign: 6, dignities: ["exalted", "own"] },
    tells: { kind: "dignity", body: "mercury", sign: 6, dignity: "exalted" },
  },
  {
    condition: { kind: "dignity", body: "mercury", oneOf: ["own"] },
    values: { kind: "dignity", sign: 6, dignities: ["exalted", "own"] },
    tells: { kind: "dignity", body: "mercury", sign: 6, dignity: "own" },
  },
  // Some rules ask for a debilitated planet and are supportive all the same. It is not named.
  {
    condition: { kind: "dignity", body: "saturn", oneOf: ["debilitated"] },
    values: { kind: "dignity", sign: 1, dignities: ["debilitated"] },
  },
  {
    condition: { kind: "clearOfSun", body: "venus" },
    values: { kind: "clearOfSun", limit: 36_000_000 },
    tells: { kind: "clearOfSun", body: "venus" },
  },
  {
    condition: { kind: "clearOfSun", body: "rahu" },
    values: { kind: "clearOfSun", limit: 0 },
  },
  {
    condition: { kind: "panchangam", limb: "nakshatra" },
    values: { kind: "panchangam", value: 4 },
    tells: { kind: "limb", value: { limb: "nakshatra", number: 4 } },
  },
  {
    condition: { kind: "inHouse", body: "moon", from: "birthMoon" },
    values: { kind: "inHouse", house: 11 },
    tells: { kind: "inHouse", body: "moon", from: "birthMoon", house: 11 },
  },
  {
    condition: { kind: "starCount" },
    values: { kind: "starCount", count: 22 },
    tells: { kind: "starCount", count: 22 },
  },
  {
    condition: { kind: "tamilDate", month: 9 },
    values: { kind: "tamilDate", day: 9 },
    tells: { kind: "tamilDate", month: 9, day: 9 },
  },
  // Parts of the day are for filtering inside the engine and are never named (POS-008).
  { condition: { kind: "dayPart" }, values: { kind: "dayPart", part: 2 } },
];

export function judged(leaf: SampleLeaf, holds: boolean): JudgedCondition {
  return { condition: leaf.condition, values: leaf.values, holds, of: [] };
}

/** Rules of any depth, judged as `evaluate` of `src/rules` does. */
export const someTrace: fc.Arbitrary<JudgedCondition> = fc.letrec<{ trace: JudgedCondition }>(
  (tie) => {
    const parts = fc.array(tie("trace"), { minLength: 1, maxLength: 3 });
    const group = (kind: "all" | "any" | "not", of: readonly JudgedCondition[]) => {
      const holding = of.filter(({ holds }) => holds).length;
      const holds = { all: holding === of.length, any: holding > 0, not: holding === 0 }[kind];
      return { condition: { kind }, values: { kind: "parts" as const }, holds, of };
    };
    return {
      trace: fc.oneof(
        { maxDepth: 3, withCrossShrink: true },
        fc
          .tuple(fc.constantFrom(...LEAVES), fc.boolean())
          .map(([leaf, holds]) => judged(leaf, holds)),
        parts.map((of) => group("all", of)),
        parts.map((of) => group("any", of)),
        tie("trace").map((of) => group("not", [of])),
      ),
    };
  },
).trace;
