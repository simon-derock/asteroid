import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { TABLES } from "../src/rules/index.ts";
import { problemsIn, type RuleFile } from "./testing/form.ts";
import { type Condition, holds, leavesOf, table } from "./testing/judge.ts";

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

it("DATA-003 every rule cites its verse and quotes nothing from it", () => {
  for (const { source, explanation, notes = [] } of rules) {
    expect(source.text).not.toBe("");
    expect(source.verse).toMatch(/\d/);
    // A quoted word or name is fine. A quoted sentence would be somebody's translation.
    for (const text of [explanation.ta, explanation.en, ...notes]) {
      for (const [, quoted = ""] of text.matchAll(/[“"]([^”"]+)[”"]/gu)) {
        expect(quoted.split(/\s+/).length, text).toBeLessThan(8);
      }
    }
  }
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

describe("RULE-004 the check understands the owner, the part of the day and the Tamil date", () => {
  const chart = { holds: true, longitudes: { moon: 0 } };
  const at = (when: Condition, given: object): boolean => holds(when, { ...chart, ...given });

  it("counts stars from the owner's to the Moon's, both included, past Revathi", () => {
    const count = (nakshatra: number, moon: number, steps: number): boolean =>
      at(
        { kind: "starCount", oneOf: [steps] },
        { owner: { nakshatra }, limbs: { nakshatra: moon } },
      );
    expect(count(5, 5, 1)).toBe(true);
    expect(count(5, 6, 2)).toBe(true);
    expect(count(27, 1, 2)).toBe(true);
    expect(count(5, 4, 27)).toBe(true);
    expect(count(5, 4, 26)).toBe(false);
  });

  it("counts signs from the birth sign, which is the 1st", () => {
    const eighth: Condition = { kind: "inHouse", body: "moon", from: "birthMoon", houses: [8] };
    expect(at(eighth, { owner: { moonSign: 6 } })).toBe(true);
    expect(at(eighth, { owner: { moonSign: 7 } })).toBe(false);
  });

  it("never finds a part of the day at night, nor a listed day in another month", () => {
    expect(at({ kind: "dayPart", oneOf: [1, 2, 3, 4, 5, 6, 7, 8] }, { dayPart: 0 })).toBe(false);
    const kari: Condition = { kind: "tamilDate", month: 1, days: [6, 15] };
    expect(at(kari, { tamilDate: { month: 1, day: 6 } })).toBe(true);
    expect(at(kari, { tamilDate: { month: 2, day: 6 } })).toBe(false);
  });

  it("uses the smaller limit from the Sun while Mercury moves backward", () => {
    const clear: Condition = { kind: "clearOfSun", body: "mercury" };
    const longitudes = { sun: 0, mercury: 13 * 3_600_000 };
    expect(at(clear, { longitudes })).toBe(false);
    expect(at(clear, { longitudes, backward: ["mercury"] })).toBe(true);
  });
});

describe("RULE-003 the rules for the owner and the day say what their tables say", () => {
  const conditionOf = (id: string): Condition => {
    const rule = rules.find((one) => one.id === id);
    if (rule === undefined) throw new Error(`no rule ${id}`);
    return rule.when;
  };
  const range = (first: number, last: number): number[] =>
    Array.from({ length: last - first + 1 }, (_, i) => first + i);

  it.each([
    ["rahu-kalam", "rahuKalam"],
    ["yamagandam", "yamagandam"],
    ["gulikai", "gulika"],
    ["ardhapraharam", "ardhapraharam"],
    ["kalan", "kalan"],
  ])("gives %s one eighth of each day", (id, name) => {
    const parts = table<Record<string, number[]>>("day-parts")[name];
    for (const vaaram of range(1, 7)) {
      const found = range(0, 8).filter((dayPart) =>
        holds(conditionOf(`opening.${id}.a`), {
          holds: true,
          longitudes: {},
          limbs: { vaaram },
          dayPart,
        }),
      );
      expect(found).toEqual([parts?.[vaaram - 1]]);
    }
  });

  it("accepts and leaves out the counted stars of the table", () => {
    const stars = table<{ good: number[]; leftOut: number[] }>("star-count");
    expect(conditionOf("opening.tara-balam.a")).toEqual({ kind: "starCount", oneOf: stars.good });
    expect(conditionOf("opening.tara-left-out.a")).toEqual({
      kind: "starCount",
      oneOf: stars.leftOut,
    });
  });

  it("lists the kari days of the table, and Mondays only at the start of Karthigai", () => {
    const listed = table<number[][]>("kari-days");
    for (const month of range(1, 12)) {
      for (const day of range(1, 32)) {
        for (const vaaram of [2, 3]) {
          const firstMonday = month === 8 && day <= 7 && vaaram === 2;
          expect(
            holds(conditionOf("opening.kari-days.a"), {
              holds: true,
              longitudes: {},
              limbs: { vaaram },
              tamilDate: { month, day },
            }),
          ).toBe(firstMonday || listed[month - 1]?.includes(day) === true);
        }
      }
    }
  });
});

it("POS-008 no rule about times to avoid can be shown to users", () => {
  const kinds = ["dayPart", "tamilDate"];
  for (const rule of rules) {
    if (!leavesOf(rule.when).some(({ kind }) => kinds.includes(kind))) continue;
    expect(rule.effect, rule.id).toBe("weakens");
  }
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

  it("gives each planet the known number of points, 337 in all, as the engine does", () => {
    const written = table<Record<string, Record<string, number[]>>>("benefic-places");
    const totals = Object.values(written).map((rows) => Object.values(rows).flat().length);
    expect(totals).toEqual([48, 49, 39, 54, 56, 52, 39]);
    expect(TABLES.find(({ id }) => id === "beneficPlaces.v1")?.values).toEqual(written);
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
