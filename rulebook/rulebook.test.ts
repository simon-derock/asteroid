import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { problemsIn, type RuleFile } from "./testing/form.ts";
import { table } from "./testing/judge.ts";

const FOLDERS = { yoga: "yogas", opening: "opening" } as const;
const files = Object.entries(FOLDERS).flatMap(([group, folder]) => {
  const place = new URL(`./${folder}/`, import.meta.url);
  return readdirSync(place)
    .filter((name) => name.endsWith(".json"))
    .map((name) => ({
      id: `${group}.${name.slice(0, -".json".length)}`,
      rule: JSON.parse(readFileSync(new URL(name, place), "utf8")) as RuleFile,
    }));
});
const rules = files.map(({ rule }) => rule);

describe("RULE-003 and RULE-004 every rule file is well formed and proved by its examples", () => {
  it.each(files)("$id", ({ id, rule }) => {
    expect(problemsIn(rule)).toEqual([]);
    expect(rule.id).toBe(id);
  });
});

it("RULE-006 rules with the same name follow different variants", () => {
  const variants = rules.map((rule) => `${rule.name.en}: ${rule.variant}`);
  expect(new Set(variants).size).toBe(rules.length);
});

it("RULE-005 no rule is approved before an astrologer has approved it", () => {
  for (const rule of rules) {
    expect(rule.status).toBe("draft");
    expect(rule).not.toHaveProperty("approvedBy");
  }
});

describe("RULE-004 the check itself notices mistakes", () => {
  const good = rules.find((rule) => rule.id === "yoga.gajakesari.a") as RuleFile;
  const changed = (change: (rule: RuleFile) => void): string[] => {
    const copy = structuredClone(good);
    change(copy);
    return problemsIn(copy);
  };

  it("accepts the untouched rule", () => {
    expect(changed(() => {})).toEqual([]);
  });

  it.each<[string, (rule: RuleFile) => void]>([
    ["a condition SPEC.md does not have", (r) => Object.assign(r.when, { kind: "strong" })],
    ["a house that does not exist", (r) => Object.assign(r.when, { houses: [0, 4] })],
    ["an extra field in a condition", (r) => Object.assign(r.when, { by: [7] })],
    [
      "a link that is not a scanned page",
      (r) => Object.assign(r.source, { link: "https://a.org" }),
    ],
    ["a verse without a number", (r) => Object.assign(r.source, { verse: "unknown" })],
    ["English in the Tamil name", (r) => Object.assign(r.name, { ta: "Gajakesari" })],
    ["an approval by a program", (r) => Object.assign(r, { status: "approved" })],
    ["a missing effect", (r) => Reflect.deleteProperty(r, "effect")],
    ["a wrong answer", (r) => Object.assign(r.examples[0] ?? {}, { holds: false })],
    ["a border without an example", (r) => r.examples.splice(2)],
  ])("notices %s", (_, change) => {
    expect(changed(change)).not.toEqual([]);
  });
});

// The texts state rules from which some tables follow. Working them out again catches slips.
describe("DATA-001 the supporting tables agree with the rules in their own texts", () => {
  const lords = table<string[]>("sign-lords");
  const exaltation = table<Record<string, { sign: number }>>("exaltation");
  const moolatrikona = table<Record<string, number>>("moolatrikona");
  const lordOf = (sign: number): string => lords[(sign - 1) % 12] ?? "";

  it("follows Brihat Jataka 2.15 for friends: the 2nd, 4th, 5th, 8th, 9th, 12th and the exaltation", () => {
    const written = table<Record<string, Record<string, string[]>>>("friendship");
    for (const [planet, start] of Object.entries(moolatrikona)) {
      const friendly = [2, 4, 5, 8, 9, 12].map((house) => lordOf(start + house - 1));
      friendly.push(lordOf(exaltation[planet]?.sign ?? 0));
      const other = [1, 3, 6, 7, 10, 11]
        .map((house) => start + house - 1)
        .filter((sign) => ((sign - 1) % 12) + 1 !== exaltation[planet]?.sign)
        .map(lordOf);
      const others = Object.keys(moolatrikona).filter((name) => name !== planet);
      const group = (inFriendly: boolean, inOther: boolean) =>
        others.filter(
          (name) => friendly.includes(name) === inFriendly && other.includes(name) === inOther,
        );
      expect(written[planet], planet).toEqual({
        friends: group(true, false),
        neutral: group(true, true),
        enemies: group(false, true),
      });
    }
  });

  it("keeps every moolatrikona sign among the planet's own and exaltation signs", () => {
    for (const [planet, sign] of Object.entries(moolatrikona)) {
      expect(lordOf(sign) === planet || exaltation[planet]?.sign === sign, planet).toBe(true);
    }
  });

  it("gives each part of the day to its planet, in weekday order from the lord of the day", () => {
    const parts = table<Record<string, number[]>>("day-parts");
    const ruler = { kalan: 0, ardhapraharam: 3, yamagandam: 4, gulika: 6 };
    for (const [name, planet] of Object.entries(ruler)) {
      const expected = [0, 1, 2, 3, 4, 5, 6].map((day) => ((planet - day + 7) % 7) + 1);
      expect(parts[name], name).toEqual(expected);
    }
    expect([...(parts.rahuKalam ?? [])].sort()).toEqual([2, 3, 4, 5, 6, 7, 8]);
  });

  it("places each of the 27 counted stars in exactly one group", () => {
    const stars = table<{ good: number[]; leftOut: number[]; leftOutInOneQuarter: object }>(
      "star-count",
    );
    const partly = Object.keys(stars.leftOutInOneQuarter).map(Number);
    const every = [...stars.good, ...stars.leftOut, ...partly].sort((a, b) => a - b);
    expect(every).toEqual(Array.from({ length: 27 }, (_, i) => i + 1));
  });
});
