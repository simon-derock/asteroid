import { describe, expect, it } from "vitest";
import {
  addDraft,
  changeDraft,
  endsNextDay,
  MOST_SLOTS,
  NOTHING_TYPED,
  problemOf,
  removeDraft,
  slotsOf,
} from "./slots.ts";

const typed = { date: "2027-01-15", from: "09:00", to: "11:30" };

describe("MUH-003 the rows of fixed times", () => {
  it("start with two and grow to five, each new one on the date of the last", () => {
    let rows = changeDraft(NOTHING_TYPED.drafts, 2, typed);
    for (let i = 0; i < 6; i++) rows = addDraft(rows);
    expect(rows).toHaveLength(MOST_SLOTS);
    expect(rows[2]).toEqual({ id: 3, date: "2027-01-15", from: "", to: "" });
    expect(new Set(rows.map(({ id }) => id)).size).toBe(MOST_SLOTS);
  });

  it("never fall below two, and keep their numbers when one is removed", () => {
    const three = addDraft(NOTHING_TYPED.drafts);
    const two = removeDraft(three, 1);
    expect(two.map(({ id }) => id)).toEqual([2, 3]);
    expect(removeDraft(two, 2)).toBe(two);
    expect(addDraft(two).map(({ id }) => id)).toEqual([2, 3, 4]);
  });

  it("are compared only when every one is complete, in the order they were typed", () => {
    const later = { ...typed, date: "2027-01-01" };
    const one = changeDraft(NOTHING_TYPED.drafts, 1, typed);
    expect(slotsOf(one)).toBeUndefined();
    expect(slotsOf(changeDraft(one, 2, later))).toEqual([typed, later]);
  });

  it("say what is missing, one step around an equal start and end", () => {
    expect(problemOf({ ...typed, to: "" })).toBe("incomplete");
    expect(problemOf({ ...typed, to: "08:59" })).toBeUndefined();
    expect(problemOf({ ...typed, to: "09:00" })).toBe("noLength");
    expect(problemOf({ ...typed, to: "09:01" })).toBeUndefined();
    expect(["08:59", "09:01", ""].map((to) => endsNextDay({ ...typed, to }))).toEqual([
      true,
      false,
      false,
    ]);
  });
});
