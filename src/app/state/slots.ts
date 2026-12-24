import type { Slot } from "../../present/contract.ts";

/** Fixed times that the user was given (MUH-003). Kept in memory only, never in the address. */
export const FEWEST_SLOTS = 2;
export const MOST_SLOTS = 5;

/** A slot that is still being typed. Parts that are not complete are empty. */
export interface Draft extends Slot {
  /** Never used twice, so a row keeps its fields when another one is removed. */
  readonly id: number;
}

export interface Comparing {
  readonly drafts: readonly Draft[];
  /** What is compared now. Typing changes nothing here until the user asks again. */
  readonly asked: readonly Slot[];
}

const EMPTY = { date: "", from: "", to: "" };

export const NOTHING_TYPED: Comparing = {
  drafts: [
    { id: 1, ...EMPTY },
    { id: 2, ...EMPTY },
  ],
  asked: [],
};

/** A hall often offers several hours of one day, so the new row starts with the last date. */
export function addDraft(drafts: readonly Draft[]): readonly Draft[] {
  if (drafts.length >= MOST_SLOTS) return drafts;
  const id = Math.max(0, ...drafts.map((draft) => draft.id)) + 1;
  return [...drafts, { ...EMPTY, id, date: drafts.at(-1)?.date ?? "" }];
}

export function removeDraft(drafts: readonly Draft[], id: number): readonly Draft[] {
  return drafts.length <= FEWEST_SLOTS ? drafts : drafts.filter((draft) => draft.id !== id);
}

export function changeDraft(
  drafts: readonly Draft[],
  id: number,
  change: Partial<Slot>,
): readonly Draft[] {
  return drafts.map((draft) => (draft.id === id ? { ...draft, ...change } : draft));
}

/** What keeps a row from being compared. */
export function problemOf({ date, from, to }: Slot): "incomplete" | "noLength" | undefined {
  if (!date || !from || !to) return "incomplete";
  return from === to ? "noLength" : undefined;
}

export const endsNextDay = ({ from, to }: Slot): boolean => to !== "" && to < from;

/** All rows as slots, in the order in which they were typed, or nothing while one is not ready. */
export function slotsOf(drafts: readonly Draft[]): readonly Slot[] | undefined {
  if (drafts.some((draft) => problemOf(draft) !== undefined)) return undefined;
  return drafts.map(({ date, from, to }) => ({ date, from, to }));
}
