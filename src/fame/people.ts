import type { Body } from "../ephemeris/sky.ts";

/** Ketu is left out because it is always opposite Rahu. */
export type FameBody = Exclude<Body, "ketu">;
/** The Moon crosses three D9 signs a day, so a date of birth without a time never settles one. */
export type FameBodyInD9 = Exclude<FameBody, "moon">;

export type Slot =
  | { readonly chart: "D1"; readonly body: FameBody }
  | { readonly chart: "D9"; readonly body: FameBodyInD9 };

/** Every sign that can be known without a birth time, in the order of the pack. */
export const SLOTS: readonly Slot[] = [
  { chart: "D1", body: "sun" },
  { chart: "D1", body: "moon" },
  { chart: "D1", body: "mars" },
  { chart: "D1", body: "mercury" },
  { chart: "D1", body: "jupiter" },
  { chart: "D1", body: "venus" },
  { chart: "D1", body: "saturn" },
  { chart: "D1", body: "rahu" },
  { chart: "D9", body: "sun" },
  { chart: "D9", body: "mars" },
  { chart: "D9", body: "mercury" },
  { chart: "D9", body: "jupiter" },
  { chart: "D9", body: "venus" },
  { chart: "D9", body: "saturn" },
  { chart: "D9", body: "rahu" },
];

/** The same text in both languages. */
export interface Words {
  readonly ta: string;
  readonly en: string;
}

export type PersonGroup = "tamil" | "indian" | "world";

export interface Person {
  /** Wikidata number, such as `Q42`. */
  readonly id: string;
  readonly name: Words;
  /** One or two occupations, the most fitting one first. */
  readonly knownFor: readonly Words[];
  /** Date of birth in the Gregorian calendar, `YYYY-MM-DD`. */
  readonly born: string;
  readonly group: PersonGroup;
  /** Number of Wikipedia language editions with an article about the person. */
  readonly editions: number;
}

export interface People {
  readonly version: string;
  readonly list: readonly Person[];
  /** The sign in each of `SLOTS` for the first person, then for the second. 0 is not certain. */
  readonly signs: Uint8Array;
}

/** The file is not a people pack. It is built and checked with the app, so this is a bug. */
export class PeopleError extends Error {}

const GROUPS: Readonly<Record<string, PersonGroup>> = { t: "tamil", i: "indian", w: "world" };

/** Reads the parsed `data/people/people.json`, whose layout `tools/people/pack.py` describes. */
export function readPeople(data: unknown): People {
  const { version, works, people } = data as Record<string, unknown>;
  if (typeof version !== "string") throw new PeopleError("no version");
  const occupations = list(works).map((pair): Words => {
    const [ta, en] = list(pair).map(text);
    return { ta: text(ta), en: text(en) };
  });
  const rows = list(people).map(list);
  const signs = new Uint8Array(rows.length * SLOTS.length);
  const persons = rows.map((row, index): Person => {
    const [number, ta, en, born, group, editions, knownFor, places] = row;
    signs.set(readSigns(text(places)), index * SLOTS.length);
    return {
      id: `Q${whole(number)}`,
      name: { ta: text(ta), en: text(en) },
      knownFor: list(knownFor).map((work) => present(occupations[whole(work)])),
      born: text(born),
      group: present(GROUPS[text(group)]),
      editions: whole(editions),
    };
  });
  return { version, list: persons, signs };
}

/** One character for each slot: 0 for not certain, then 1 to 9, a, b and c for the signs. */
function readSigns(characters: string): number[] {
  const signs = [...characters].map((character) => Number.parseInt(character, 13));
  if (signs.length !== SLOTS.length || signs.some(Number.isNaN)) {
    throw new PeopleError(`not a list of signs: ${characters}`);
  }
  return signs;
}

function list(value: unknown): readonly unknown[] {
  if (!Array.isArray(value)) throw new PeopleError("not a list");
  return value;
}

function text(value: unknown): string {
  if (typeof value !== "string" || value === "") throw new PeopleError("not a text");
  return value;
}

function whole(value: unknown): number {
  if (!Number.isSafeInteger(value)) throw new PeopleError("not a whole number");
  return value as number;
}

function present<T>(value: T | undefined): T {
  if (value === undefined) throw new PeopleError("an unknown occupation or group");
  return value;
}
