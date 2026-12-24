import { describe, expect, it } from "vitest";
import { SIGN_MAS } from "../units/angle.ts";
import { checkExamples } from "./examples.ts";
import { type ApprovedRule, parseRule, parseRulebook, type Rule, rulesForUsers } from "./rule.ts";
import { signIn } from "./testing/stand-ins.ts";

// The example of SPEC.md section 8, with invented examples. Not a reviewed rule.
const gajakesari = {
  id: "yoga.gajakesari.a",
  name: { ta: "கஜகேசரி யோகம்", en: "Gajakesari Yoga" },
  source: { text: "Brihat Parashara Hora Shastra", verse: "to be confirmed" },
  variant: "Counted from the Moon alone",
  effect: "supports",
  notes: ["The verse has not been checked."],
  status: "draft",
  when: { kind: "inHouse", body: "jupiter", from: "moon", houses: [1, 4, 7, 10] },
  examples: [
    // Jupiter on the first milliarcsecond of the 4th sign from the Moon, then of the 5th.
    { holds: true, longitudes: { moon: 0, jupiter: 3 * SIGN_MAS } },
    { holds: false, longitudes: { moon: 0, jupiter: 4 * SIGN_MAS } },
  ],
};
const approved = {
  ...gajakesari,
  source: { text: "An invented text", verse: "1.2", link: "https://example.org/page/9" },
  explanation: { ta: "விளக்கம்", en: "An explanation" },
  notes: [],
  status: "approved",
  approvedBy: "An invented reviewer",
};

const problems = (data: unknown): string[] => {
  const parsed = parseRule(data);
  return parsed.ok ? [] : parsed.problems.map(({ path, message }) => `${path}: ${message}`);
};
const read = (data: unknown): Rule => {
  const parsed = parseRule(data);
  if (!parsed.ok) throw new Error(JSON.stringify(parsed.problems));
  return parsed.value;
};

describe("RULE-003 a rule names itself and its source", () => {
  it("reads a complete rule unchanged", () => {
    expect(read(gajakesari)).toEqual(gajakesari);
    expect(read(approved)).toEqual(approved);
  });

  it.each(["id", "name", "source", "variant", "effect", "status", "when", "examples"])(
    "refuses a rule without %s",
    (key) => {
      expect(problems({ ...gajakesari, [key]: undefined })).not.toEqual([]);
      const { [key as "id"]: _, ...rest } = gajakesari;
      expect(problems(rest)).toEqual([`${key}: missing`]);
    },
  );

  it("needs both names and both parts of the source", () => {
    expect(problems({ ...gajakesari, name: { en: "Gajakesari Yoga", ta: " " } })).toEqual([
      'name.ta: expected text, got " "',
    ]);
    expect(problems({ ...gajakesari, source: { text: "A text" } })).toEqual([
      "source.verse: missing",
    ]);
  });

  it("may link to the scanned page, and leaves out what is not given", () => {
    const linked = (link: string) => ({ ...approved, source: { ...approved.source, link } });
    expect(problems(linked("http://example.org/9"))).toEqual([
      "source.link: expected an https address",
    ]);
    const { notes: _, ...short } = gajakesari;
    expect(read(short).notes).toEqual([]);
    expect(read(short)).not.toHaveProperty("explanation");
    expect(read(short).source).not.toHaveProperty("link");
  });

  it("refuses an id that is not stable, lower-case and dotted", () => {
    for (const id of ["Yoga.A", "yoga", "yoga..a", "yoga a.b"]) {
      expect(problems({ ...gajakesari, id })).toHaveLength(1);
    }
  });
});

describe("RULE-004 a rule is proved by its examples", () => {
  const found = (rule: unknown): string[] =>
    checkExamples(read(rule), signIn).map(({ path, message }) => `${path}: ${message}`);

  it("accepts a match, a non-match and an example at both borders", () => {
    expect(found(gajakesari)).toEqual([]);
  });

  it("notices an example with the wrong answer", () => {
    const examples = [...gajakesari.examples, { holds: true, longitudes: { moon: 0, jupiter: 5 } }];
    expect(found({ ...gajakesari, examples })).toEqual([]);
    const wrong = [...gajakesari.examples, { holds: false, longitudes: { moon: 0, jupiter: 5 } }];
    expect(found({ ...gajakesari, examples: wrong })).toEqual([
      "examples[2]: the rule does not give false",
    ]);
  });

  it("notices a missing non-match, a missing border and a missing body", () => {
    const [match, noMatch] = gajakesari.examples;
    expect(found({ ...gajakesari, examples: [match] })).toEqual([
      "examples: none fails to match",
      "examples: none is at the end of condition 1 (inHouse)",
    ]);
    const inside = { holds: true, longitudes: { moon: 7, jupiter: 3 * SIGN_MAS + 7 } };
    expect(found({ ...gajakesari, examples: [inside, noMatch] })).toEqual([
      "examples: none is at the start of condition 1 (inHouse)",
    ]);
    const incomplete = { holds: true, longitudes: { moon: 7 } };
    expect(found({ ...gajakesari, examples: [...gajakesari.examples, incomplete] })).toEqual([
      "examples[2]: gives no value for jupiter",
    ]);
  });

  it("covers the Lagnam, the distance from the Sun and the panchangam", () => {
    const when = {
      kind: "all",
      of: [
        { kind: "ownsHouse", body: "sun", houses: [1] },
        { kind: "clearOfSun", body: "moon" },
        { kind: "panchangam", limb: "tithi", oneOf: [30, 1] },
      ],
    };
    const DEGREE = 3_600_000;
    const at = (lagnam: number, moon: number, tithi: number, holds: boolean) => ({
      holds,
      longitudes: { sun: 0, moon, lagnam },
      limbs: { tithi },
    });
    const examples = [
      at(4 * SIGN_MAS, 12 * DEGREE, 30, true),
      at(5 * SIGN_MAS, 348 * DEGREE + 1, 2, false),
    ];
    expect(found({ ...gajakesari, when, examples })).toEqual([]);
  });

  it("covers lords, the owner, parts of the day and Tamil dates", () => {
    const when = {
      kind: "all",
      of: [
        { kind: "inHouse", body: { lordOf: 1 }, from: "birthMoon", houses: [2] },
        { kind: "starCount", oneOf: [27, 1] },
        { kind: "dayPart", oneOf: [1, 8] },
        { kind: "tamilDate", month: 1, days: [1, 2] },
      ],
    };
    // Mesham rises, so the planet is Mars. No other is needed.
    const at = (mars: number, star: number, dayPart: number, date: object, holds: boolean) => ({
      holds,
      longitudes: { lagnam: 5, mars },
      limbs: { nakshatra: star },
      owner: { nakshatra: 10, moonSign: 4 },
      dayPart,
      tamilDate: date,
    });
    const examples = [
      at(4 * SIGN_MAS, 9, 1, { month: 1, day: 1 }, true),
      at(5 * SIGN_MAS, 11, 0, { month: 1, day: 3 }, false),
    ];
    expect(found({ ...gajakesari, when, examples })).toEqual([]);
    const [first, second] = examples;
    const { owner: _, dayPart: __, ...less } = first ?? {};
    expect(found({ ...gajakesari, when, examples: [first, second, less] })).toEqual([
      "examples[2]: gives no value for owner.moonSign",
      "examples[2]: gives no value for owner.nakshatra",
      "examples[2]: gives no value for dayPart",
    ]);
  });

  it("finds the end of a month's last day on the first of the next month", () => {
    const when = { kind: "tamilDate", month: 12, days: [29, 30, 31, 32] };
    const on = (month: number, day: number, holds: boolean) => ({
      holds,
      longitudes: {},
      tamilDate: { month, day },
    });
    const examples = [on(12, 29, true), on(1, 1, false)];
    expect(found({ ...gajakesari, when, examples })).toEqual([]);
  });

  it("reads limbs and the Lagnam within their ranges", () => {
    const example = { holds: true, longitudes: { moon: -1, lagnam: 0.5 }, limbs: { tithi: 31 } };
    expect(problems({ ...gajakesari, examples: [example] })).toEqual([
      "examples[0].longitudes.lagnam: expected a whole number from 0 to 1295999999, got 0.5",
      "examples[0].longitudes.moon: expected a whole number from 0 to 1295999999, got -1",
      "examples[0].limbs.tithi: expected a whole number from 1 to 30, got 31",
    ]);
  });
});

describe("RULE-005 draft rules never reach users", () => {
  it("passes on approved rules only, and the type has no room for a draft", () => {
    const shown: readonly ApprovedRule[] = rulesForUsers([read(gajakesari), read(approved)]);
    expect(shown).toEqual([approved]);
    // @ts-expect-error A draft must not be accepted where an approved rule is needed.
    const refused: ApprovedRule = read(gajakesari);
    expect(refused.status).toBe("draft");
  });

  it("needs a named approver and a settled verse for approval", () => {
    const { approvedBy: _, ...unnamed } = approved;
    expect(problems(unnamed)).toEqual(["approvedBy: expected text, got undefined"]);
    expect(problems({ ...approved, source: gajakesari.source })).toEqual([
      "source.verse: an approved rule needs its verse",
    ]);
    expect(problems({ ...approved, notes: ["Which edition?"] })).toEqual([
      "notes: an approved rule has no open notes",
    ]);
    expect(problems({ ...approved, explanation: undefined })).toEqual([
      "explanation: an approved rule needs one",
    ]);
    expect(problems({ ...gajakesari, approvedBy: "Someone" })).toEqual([
      "approvedBy: a draft has no approver",
    ]);
    expect(problems({ ...gajakesari, status: "reviewed" })).toEqual([
      'status: expected one of draft, approved, got "reviewed"',
    ]);
  });
});

describe("RULE-006 readings that disagree stay separate rules", () => {
  const other = { ...gajakesari, id: "yoga.gajakesari.b", variant: "Counted from the Lagnam too" };
  const inBook = (rules: unknown): string[] => {
    const parsed = parseRulebook(rules);
    return parsed.ok ? [] : parsed.problems.map(({ path, message }) => `${path}: ${message}`);
  };

  it("keeps both, in the order given", () => {
    const parsed = parseRulebook([gajakesari, other]);
    expect(parsed.ok && parsed.value.map((rule) => rule.id)).toEqual([
      "yoga.gajakesari.a",
      "yoga.gajakesari.b",
    ]);
  });

  it("refuses a repeated id and a repeated name with the same variant", () => {
    expect(inBook([gajakesari, { ...other, id: gajakesari.id }])).toEqual([
      "[1].id: has the same id as [0]",
    ]);
    expect(inBook([gajakesari, { ...other, variant: gajakesari.variant }])).toEqual([
      "[1].variant: has the same name and variant as [0]",
    ]);
    expect(inBook({})).toEqual([": expected a list of rules"]);
  });
});
