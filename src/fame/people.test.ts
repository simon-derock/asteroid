import { describe, expect, it } from "vitest";
import { PeopleError, readPeople, SLOTS } from "./people.ts";

const WORKS = [
  ["கவிஞர்", "poet"],
  ["பாடகர்", "singer"],
];
const ROW = [7, "அ", "A", "1901-02-03", "t", 40, [1, 0], "123456789abc001"];

describe("reading the people pack", () => {
  it("DATA-004 gives each person's names, work, group and signs", () => {
    const people = readPeople({ version: "1.0.0", works: WORKS, people: [ROW, ROW] });
    expect(people.version).toBe("1.0.0");
    expect(people.list[0]).toEqual({
      id: "Q7",
      name: { ta: "அ", en: "A" },
      knownFor: [
        { ta: "பாடகர்", en: "singer" },
        { ta: "கவிஞர்", en: "poet" },
      ],
      born: "1901-02-03",
      group: "tamil",
      editions: 40,
    });
    const signs = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 0, 0, 1];
    expect([...people.signs]).toEqual([...signs, ...signs]);
  });

  it("FAME-003 has no slot for the Lagnam, a house or the Moon in D9", () => {
    const names = SLOTS.map(({ chart, body }) => `${chart} ${body}`);
    expect(names).toHaveLength(15);
    expect(names).not.toContain("D9 moon");
    expect(names.join()).not.toMatch(/lagnam|house/i);
  });

  it.each([
    ["a missing version", { works: WORKS, people: [] }],
    ["people that are not a list", { version: "1", works: WORKS, people: {} }],
    ["an empty name", { version: "1", works: WORKS, people: [ROW.with(1, "")] }],
    ["a name that is not a text", { version: "1", works: WORKS, people: [ROW.with(2, 5)] }],
    ["a number that is not whole", { version: "1", works: WORKS, people: [ROW.with(5, 1.5)] }],
    ["an unknown group", { version: "1", works: WORKS, people: [ROW.with(4, "x")] }],
    ["an unknown occupation", { version: "1", works: WORKS, people: [ROW.with(6, [2])] }],
    ["too few signs", { version: "1", works: WORKS, people: [ROW.with(7, "12345678901234")] }],
    ["too many signs", { version: "1", works: WORKS, people: [ROW.with(7, "1234567890123456")] }],
    [
      "a sign after Meenam",
      { version: "1", works: WORKS, people: [ROW.with(7, "d23456789abc001")] },
    ],
  ])("DATA-004 refuses %s", (_, data) => {
    expect(() => readPeople(data)).toThrow(PeopleError);
  });
});
