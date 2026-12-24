import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { type Sign, sign } from "../units/angle.ts";
import {
  type Arrangement,
  type Match,
  matchBoard,
  matchChart,
  type Rarity,
  type SharedFeature,
} from "./match.ts";
import { type FameBodyInD9, type People, readPeople, SLOTS } from "./people.ts";

const EVERYONE = { language: "en", limit: Number.POSITIVE_INFINITY } as const;
const NO_SIGNS = "000000000000000";

interface Invented {
  readonly group?: "t" | "i" | "w";
  readonly editions?: number;
  /** Signs by slot, such as `{ "D1 sun": 1 }`. */
  readonly signs?: Readonly<Record<string, number>>;
}

function written(signs: Readonly<Record<string, number>>): string {
  return SLOTS.map(({ chart, body }) => (signs[`${chart} ${body}`] ?? 0).toString(13)).join("");
}

/** Invented people, numbered from Q1. */
function collection(invented: readonly Invented[]): People {
  return readPeople({
    version: "test",
    works: [["கவிஞர்", "poet"]],
    people: invented.map(({ group = "w", editions = 50, signs = {} }, index) => [
      index + 1,
      `அ${index}`,
      `A${index}`,
      "1900-01-01",
      group,
      editions,
      [0],
      written(signs),
    ]),
  });
}

function arrangement(signs: Readonly<Record<string, number>>): Arrangement {
  const pick = (chart: string): Record<string, Sign> =>
    Object.fromEntries(
      Object.entries(signs)
        .filter(([slot]) => slot.startsWith(chart))
        .map(([slot, value]) => [slot.slice(3), sign(value)]),
    );
  return { D1: pick("D1"), D9: pick("D9") };
}

const ids = (matches: readonly Match[]): string[] => matches.map(({ person }) => person.id);

/** The shared placements as text such as `D1 sun 1`, read back from the structured answer. */
function claims(shared: SharedFeature): string[] {
  switch (shared.kind) {
    case "inSign":
      return shared.bodies.map((body) => `${shared.chart} ${body} ${shared.sign}`);
    case "inBothCharts":
      return ["D1", "D9"].map((chart) => `${chart} ${shared.body} ${shared.sign}`);
    case "placements":
      return shared.placements.map((one) => `${one.chart} ${one.body} ${one.sign}`);
  }
}

/** Every certain placement of one person, or of an arrangement, as the same kind of text. */
function facts(people: People, row: number): Set<string> {
  return new Set(
    SLOTS.flatMap(({ chart, body }, slot) => {
      const value = people.signs[row * SLOTS.length + slot];
      return value ? [`${chart} ${body} ${value}`] : [];
    }),
  );
}
function placed({ D1, D9 }: Arrangement): Set<string> {
  return new Set([
    ...Object.entries(D1).map(([body, value]) => `D1 ${body} ${value}`),
    ...Object.entries(D9).map(([body, value]) => `D9 ${body} ${value}`),
  ]);
}

function inBoth(one: ReadonlySet<string>, other: ReadonlySet<string>): Set<string> {
  return new Set([...one].filter((fact) => other.has(fact)));
}

/** Counts by the definition of FAME-002, with sets of text instead of bits. */
function slowRarity(people: People, claimed: readonly string[]): Rarity {
  const everyone = people.list.map((_, row) => facts(people, row));
  const certain = (set: Set<string>, claim: string): boolean =>
    [...set].some((fact) => fact.startsWith(claim.slice(0, claim.lastIndexOf(" ") + 1)));
  return {
    have: everyone.filter((set) => claimed.every((claim) => set.has(claim))).length,
    known: everyone.filter((set) => claimed.every((claim) => certain(set, claim))).length,
  };
}

/** Everything that may be said about a chart and a person, by the definition of `SharedFeature`. */
function slowFeatures(shared: ReadonlySet<string>): string[][] {
  const all = [...shared];
  const parts = all.map((claim) => claim.split(" ") as [string, string, string]);
  const together = parts.map(([chart, , value]) =>
    all.filter((claim) => claim.startsWith(`${chart} `) && claim.endsWith(` ${value}`)),
  );
  const bothCharts = parts
    .filter(([chart, body, value]) => chart === "D1" && shared.has(`D9 ${body} ${value}`))
    .map(([, body, value]) => [`D1 ${body} ${value}`, `D9 ${body} ${value}`]);
  return [...together, ...bothCharts];
}

const someSigns = fc.dictionary(
  fc.constantFrom(...SLOTS.map(({ chart, body }) => `${chart} ${body}`)),
  // Few signs, so that sharing is common.
  fc.integer({ min: 1, max: 4 }),
  { minKeys: 1 },
);
const somePeople = fc
  .array(
    fc.record({
      group: fc.constantFrom("t" as const, "i" as const, "w" as const),
      editions: fc.integer({ min: 10, max: 13 }),
      signs: someSigns,
    }),
    { minLength: 1, maxLength: 30 },
  )
  .map(collection);

describe("beside a chart", () => {
  it("FAME-001 names a person and the one thing shared", () => {
    const people = collection([{ signs: { "D1 mars": 5 } }, { signs: { "D1 mars": 6 } }]);
    expect(matchChart(people, arrangement({ "D1 mars": 5, "D1 sun": 1 }), EVERYONE)).toEqual([
      {
        person: people.list[0],
        shared: { kind: "inSign", chart: "D1", sign: 5, bodies: ["mars"] },
        rarity: { have: 1, known: 2 },
      },
    ]);
  });

  it("FAME-001 says that bodies stand together when they share one sign", () => {
    const signs = { "D1 mars": 5, "D1 venus": 5, "D1 sun": 5, "D9 mars": 9, "D9 venus": 9 };
    const people = collection([{ signs: { ...signs, "D1 sun": 4 } }, { signs: { "D9 mars": 9 } }]);
    const [first] = matchChart(people, arrangement(signs), EVERYONE);
    expect(first?.shared).toEqual({
      kind: "inSign",
      chart: "D1",
      sign: 5,
      bodies: ["mars", "venus"],
    });
  });

  it("FAME-001 says when a planet has one sign in D1 and D9", () => {
    const signs = { "D1 jupiter": 4, "D9 jupiter": 4 };
    const people = collection([
      { signs },
      { signs: { ...signs, "D9 jupiter": 5 } },
      { signs: { ...signs, "D1 jupiter": 5 } },
    ]);
    const matches = matchChart(people, arrangement(signs), EVERYONE);
    expect(matches[0]).toEqual({
      person: people.list[0],
      shared: { kind: "inBothCharts", sign: 4, body: "jupiter" },
      rarity: { have: 1, known: 3 },
    });
    // The others share only half of it, so it is not claimed for them.
    expect(matches.slice(1).map(({ shared }) => shared.kind)).toEqual(["inSign", "inSign"]);
  });

  it("FAME-002 FAME-003 the claim is true for both sides and is the rarest there is", async () => {
    await fc.assert(
      fc.property(somePeople, someSigns, (people, signs) => {
        const chart = arrangement(signs);
        const matches = matchChart(people, chart, EVERYONE);
        const named = new Set(ids(matches));
        people.list.forEach((person, row) => {
          const shared = inBoth(facts(people, row), placed(chart));
          expect(named.has(person.id)).toBe(shared.size > 0);
        });
        for (const { person, shared, rarity } of matches) {
          const row = people.list.indexOf(person);
          const both = inBoth(facts(people, row), placed(chart));
          const claimed = claims(shared);
          expect(claimed.every((claim) => both.has(claim))).toBe(true);
          expect(rarity).toEqual(slowRarity(people, claimed));
          for (const other of slowFeatures(both)) {
            const { have, known } = slowRarity(people, other);
            expect(rarity.have * known).toBeLessThanOrEqual(have * rarity.known);
          }
        }
      }),
    );
  });

  it("FAME-002 FAME-004 orders by rarity, then for Tamil by group, then by fame", async () => {
    const place = { tamil: 0, indian: 1, world: 2 };
    await fc.assert(
      fc.property(
        somePeople,
        someSigns,
        fc.constantFrom("ta" as const, "en" as const),
        (people, signs, language) => {
          const matches = matchChart(people, arrangement(signs), { ...EVERYONE, language });
          matches.slice(1).forEach((next, index) => {
            const before = matches[index] as Match;
            const rarer = before.rarity.have * next.rarity.known;
            const commoner = next.rarity.have * before.rarity.known;
            expect(rarer).toBeLessThanOrEqual(commoner);
            if (rarer !== commoner) return;
            const groups = [before, next].map(({ person }) =>
              language === "ta" ? place[person.group] : 0,
            ) as [number, number];
            expect(groups[0]).toBeLessThanOrEqual(groups[1]);
            if (groups[0] !== groups[1]) return;
            expect(before.person.editions).toBeGreaterThanOrEqual(next.person.editions);
          });
        },
      ),
    );
  });

  it("FAME-004 puts Tamil and Indian people first for Tamil readers only", () => {
    const signs = { "D1 mars": 5 };
    const people = collection([
      { signs, group: "w", editions: 90 },
      { signs, group: "i", editions: 20 },
      { signs, group: "t", editions: 10 },
      { signs, group: "t", editions: 11 },
    ]);
    const chart = arrangement(signs);
    expect(ids(matchChart(people, chart, { ...EVERYONE, language: "ta" }))).toEqual([
      "Q4",
      "Q3",
      "Q2",
      "Q1",
    ]);
    expect(ids(matchChart(people, chart, { language: "en", limit: 2 }))).toEqual(["Q1", "Q2"]);
  });

  it("SOLVE-008 orders equally known people by number, so the order never changes", () => {
    const signs = { "D1 mars": 5 };
    const people = collection([{ signs }, { signs }, { signs }]);
    const backwards = { ...people, list: people.list.toReversed() };
    const chart = arrangement(signs);
    expect(ids(matchChart(people, chart, EVERYONE))).toEqual(["Q1", "Q2", "Q3"]);
    expect(ids(matchChart(backwards, chart, EVERYONE))).toEqual(["Q1", "Q2", "Q3"]);
  });

  it("FAME-003 never compares a sign that is not certain", () => {
    const people = readPeople({
      version: "test",
      works: [["கவிஞர்", "poet"]],
      people: [[1, "அ", "A", "1900-01-01", "w", 50, [0], NO_SIGNS]],
    });
    expect(matchChart(people, arrangement({ "D1 sun": 1 }), EVERYONE)).toEqual([]);
    expect(matchChart(people, arrangement({}), EVERYONE)).toEqual([]);
  });
});

describe("on the board", () => {
  it("FAME-006 finds the people born under everything placed so far", async () => {
    await fc.assert(
      fc.property(somePeople, someSigns, (people, signs) => {
        const board = arrangement(signs);
        const pieces = placed(board);
        const expected = people.list.filter((_, row) =>
          [...pieces].every((piece) => facts(people, row).has(piece)),
        );
        const matches = matchBoard(people, board, EVERYONE);
        expect(new Set(ids(matches))).toEqual(new Set(expected.map(({ id }) => id)));
        for (const { shared, rarity } of matches) {
          expect(new Set(claims(shared))).toEqual(pieces);
          expect(rarity).toEqual(slowRarity(people, [...pieces]));
          expect(rarity.have).toBe(expected.length);
        }
      }),
    );
  });

  it.each([
    ["one body", { "D1 mars": 5 }, "inSign"],
    ["two bodies in one sign", { "D1 mars": 5, "D1 sun": 5 }, "inSign"],
    ["two bodies in two signs", { "D1 mars": 5, "D1 sun": 6 }, "placements"],
    ["one body in one sign of both charts", { "D1 mars": 5, "D9 mars": 5 }, "inBothCharts"],
    ["one body in two signs", { "D1 mars": 5, "D9 mars": 6 }, "placements"],
    ["two bodies in one sign of two charts", { "D1 mars": 5, "D9 sun": 5 }, "placements"],
    ["three pieces in one sign", { "D1 sun": 5, "D1 mars": 5, "D9 sun": 5 }, "placements"],
  ])("FAME-006 describes %s", (_, signs: Record<string, number>, kind) => {
    const [match] = matchBoard(collection([{ signs }]), arrangement(signs), EVERYONE);
    expect(match?.shared.kind).toBe(kind);
  });

  it("FAME-006 names nobody before the first piece is placed", () => {
    expect(matchBoard(collection([{ signs: { "D1 sun": 1 } }]), arrangement({}), EVERYONE)).toEqual(
      [],
    );
  });

  it("FAME-004 orders by group and fame, and stops at the limit", () => {
    const signs = { "D1 mars": 5, "D9 sun": 2 };
    const people = collection([
      { signs, editions: 90 },
      { signs, group: "i", editions: 20 },
      { signs: { "D1 mars": 5 }, group: "t" },
    ]);
    const board = arrangement(signs);
    expect(ids(matchBoard(people, board, { language: "ta", limit: 9 }))).toEqual(["Q2", "Q1"]);
    expect(matchBoard(people, board, { language: "en", limit: 1 })).toEqual([
      {
        person: people.list[0],
        shared: {
          kind: "placements",
          placements: [
            { chart: "D1", body: "mars", sign: 5 },
            { chart: "D9", body: "sun", sign: 2 },
          ],
        },
        rarity: { have: 2, known: 2 },
      },
    ]);
  });
});

// Neither line compiles without its comment.
// @ts-expect-error FAME-003: the Moon's D9 sign cannot be asked for.
export const moonInD9: FameBodyInD9 = "moon";
// @ts-expect-error FAME-003: the Lagnam cannot be asked for.
export const lagnam: Arrangement["D1"] = { lagnam: 1 };
