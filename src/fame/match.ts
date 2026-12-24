import type { Sign } from "../units/angle.ts";
import {
  type FameBody,
  type FameBodyInD9,
  type People,
  type Person,
  type PersonGroup,
  SLOTS,
  type Slot,
} from "./people.ts";

/**
 * What is known of a chart, or the pieces on a board so far. Whatever is left out is not compared.
 * The Lagnam, D10 and the Moon in D9 have no place here, because no birth time is known for the
 * people in the collection (FAME-003).
 */
export interface Arrangement {
  readonly D1: Readonly<Partial<Record<FameBody, Sign>>>;
  readonly D9: Readonly<Partial<Record<FameBodyInD9, Sign>>>;
}

export type SharedPlacement = Slot & { readonly sign: Sign };

/** One thing that is true of both charts. */
export type SharedFeature =
  /** One or more bodies in one sign of one chart. More than one means they stand together. */
  | {
      readonly kind: "inSign";
      readonly chart: Slot["chart"];
      readonly sign: Sign;
      readonly bodies: readonly FameBody[];
    }
  /** A body in the same sign in D1 and in D9. */
  | { readonly kind: "inBothCharts"; readonly sign: Sign; readonly body: FameBody }
  /** Any other set of placements, such as everything on a board. */
  | { readonly kind: "placements"; readonly placements: readonly SharedPlacement[] };

/** `have` of the `known` people for whom this can be told have it too. Both count this person. */
export interface Rarity {
  readonly have: number;
  readonly known: number;
}

export interface Match {
  readonly person: Person;
  readonly shared: SharedFeature;
  readonly rarity: Rarity;
}

export interface MatchOptions {
  readonly language: "ta" | "en";
  readonly limit: number;
}

/** A set of `SLOTS`, one bit for each. */
type SlotSet = number;

/** Beside a chart: each person with the rarest thing shared, rarest first (FAME-002, FAME-004). */
export function matchChart(people: People, chart: Arrangement, options: MatchOptions): Match[] {
  const compared = compare(people, chart);
  const rarityOf = rarities(compared);
  const things = comparable(compared.subject);
  const found: Found[] = [];
  people.list.forEach((person, row) => {
    const shared = compared.shared[row] ?? 0;
    let rarest: Found | undefined;
    for (const { slots, whole } of things) {
      const both = shared & slots;
      if (both === 0 || (whole && both !== slots)) continue;
      const next: Found = { person, slots: both, rarity: rarityOf(both) };
      if (!rarest || byRarity(next, rarest) < 0) rarest = next;
    }
    if (rarest) found.push(rarest);
  });
  return ordered(found, compared.subject, options);
}

/** On a board: people born under everything that has been placed so far (FAME-006). */
export function matchBoard(people: People, board: Arrangement, options: MatchOptions): Match[] {
  const compared = compare(people, board);
  const slots = compared.subject.reduce<SlotSet>(
    (set, sign, slot) => (sign ? set | (1 << slot) : set),
    0,
  );
  if (slots === 0) return [];
  const rarity = rarities(compared)(slots);
  const found = people.list
    .filter((_, row) => compared.shared[row] === slots)
    .map((person): Found => ({ person, slots, rarity }));
  return ordered(found, compared.subject, options);
}

interface Found {
  readonly person: Person;
  readonly slots: SlotSet;
  readonly rarity: Rarity;
}

interface Compared {
  /** The sign in each slot, 0 where the chart or board says nothing. */
  readonly subject: readonly number[];
  /** For each person, the slots that hold the same sign as the subject. */
  readonly shared: Uint16Array;
  /** For each person, the slots whose sign is certain. */
  readonly certain: Uint16Array;
}

function compare(people: People, { D1, D9 }: Arrangement): Compared {
  const subject = SLOTS.map((slot) => (slot.chart === "D1" ? D1[slot.body] : D9[slot.body]) ?? 0);
  const shared = new Uint16Array(people.list.length);
  const certain = new Uint16Array(people.list.length);
  let next = 0;
  for (let row = 0; row < shared.length; row++) {
    let same: SlotSet = 0;
    let told: SlotSet = 0;
    for (let slot = 0; slot < subject.length; slot++) {
      const sign = people.signs[next++];
      if (!sign) continue;
      told |= 1 << slot;
      if (sign === subject[slot]) same |= 1 << slot;
    }
    shared[row] = same;
    certain[row] = told;
  }
  return { subject, shared, certain };
}

/** Counts each set of slots once, however many people share it. */
function rarities({ shared, certain }: Compared): (slots: SlotSet) => Rarity {
  const counted = new Map<SlotSet, Rarity>();
  return (slots) => {
    let rarity = counted.get(slots);
    if (!rarity) {
      let have = 0;
      let known = 0;
      for (const set of shared) if ((set & slots) === slots) have++;
      for (const set of certain) if ((set & slots) === slots) known++;
      rarity = { have, known };
      counted.set(slots, rarity);
    }
    return rarity;
  };
}

/** What can be said in one breath: the bodies in one sign, or a body with one sign in both charts. */
function comparable(subject: readonly number[]): { slots: SlotSet; whole: boolean }[] {
  const bySign = new Map<string, SlotSet>();
  const byBody = new Map<string, SlotSet>();
  subject.forEach((sign, slot) => {
    if (!sign) return;
    const { chart, body } = slotAt(slot);
    for (const [sets, key] of [
      [bySign, `${chart} ${sign}`],
      [byBody, `${body} ${sign}`],
    ] as const) {
      sets.set(key, (sets.get(key) ?? 0) | (1 << slot));
    }
  });
  const pairs = [...byBody.values()].filter((slots) => (slots & (slots - 1)) !== 0);
  return [
    ...[...bySign.values()].map((slots) => ({ slots, whole: false })),
    ...pairs.map((slots) => ({ slots, whole: true })),
  ];
}

function ordered(found: Found[], subject: readonly number[], options: MatchOptions): Match[] {
  const rank: Readonly<Record<PersonGroup, number>> =
    options.language === "ta"
      ? { tamil: 0, indian: 1, world: 2 }
      : { tamil: 0, indian: 0, world: 0 };
  return found
    .sort(
      (a, b) =>
        byRarity(a, b) ||
        rank[a.person.group] - rank[b.person.group] ||
        b.person.editions - a.person.editions ||
        (a.person.id < b.person.id ? -1 : 1),
    )
    .slice(0, options.limit)
    .map(({ person, slots, rarity }) => ({ person, shared: describe(slots, subject), rarity }));
}

/** Negative when `a` is rarer. Whole numbers only, so equal shares are exactly equal. */
function byRarity({ rarity: a }: Found, { rarity: b }: Found): number {
  return a.have * b.known - b.have * a.known;
}

function describe(slots: SlotSet, subject: readonly number[]): SharedFeature {
  const placements = subject.flatMap((sign, slot): SharedPlacement[] =>
    slots & (1 << slot) ? [{ ...slotAt(slot), sign: sign as Sign }] : [],
  );
  const [first] = placements;
  if (first && placements.every(({ sign }) => sign === first.sign)) {
    const { chart, sign, body } = first;
    if (placements.every((placement) => placement.chart === chart)) {
      return { kind: "inSign", chart, sign, bodies: placements.map((placement) => placement.body) };
    }
    if (placements.length === 2 && placements.every((placement) => placement.body === body)) {
      return { kind: "inBothCharts", sign, body };
    }
  }
  return { kind: "placements", placements };
}

function slotAt(index: number): Slot {
  const slot = SLOTS[index];
  if (!slot) throw new RangeError(`no slot ${index}`);
  return slot;
}
