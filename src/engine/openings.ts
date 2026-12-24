import type { Board, Language, SearchEvent } from "../present/contract.ts";
import { type ApprovedRule, type Condition, ownerFromNakshatra } from "../rules/index.ts";
import { sourcesAt } from "../solver/index.ts";
import type { Nakshatra } from "../units/angle.ts";
import type { Loaded } from "./data.ts";
import { inGroup } from "./findings.ts";
import { type Aim, searchBoards } from "./search.ts";
import { siteOf } from "./site.ts";

/**
 * Good times for opening a shop (MUH-001). A time is good when at least one approved rule supports
 * it, beside whatever the user placed on the board. The more rules agree, the earlier it comes in
 * the list. Rules that weaken a time only move it down (POS-001).
 *
 * Which rules a time must meet is for the astrologer to say (OPEN-4). Until a rule is approved,
 * only the user's own pieces are looked for, and the result says so.
 */
export function openingsOn(
  loaded: Loaded,
  boards: readonly Board[],
  nakshatra: number,
  language: Language,
): Generator<SearchEvent, void> {
  const owner = ownerFromNakshatra(starOf(nakshatra));
  const [first] = boards;
  const sources = first && sourcesAt(loaded.index, siteOf(loaded.zones, first.place), owner);
  const rules = sources ? inGroup(loaded.rules, "opening", sources) : [];
  const supporting = conditionsOf(rules, "supports");
  if (supporting.length === 0) {
    const placed = boards.filter(({ placements }) =>
      placements.some(({ wish }) => wish === "must"),
    );
    return searchBoards(loaded, placed, language, {
      ...NO_RULES,
      facts: [{ kind: "noOpeningRule" }],
    });
  }
  const against = conditionsOf(rules, "weakens").map((of): Condition => ({ kind: "not", of }));
  return searchBoards(loaded, boards, language, {
    group: "opening",
    must: [{ kind: "any", of: supporting }],
    prefer: [...supporting, ...against],
    owner,
    // Rules come and go within hours. The best stretch is the one its reasons hold for.
    show: "best",
    facts: [],
  });
}

const NO_RULES: Aim = { group: "opening", must: [], prefer: [], show: "window", facts: [] };

const conditionsOf = (rules: readonly ApprovedRule[], effect: ApprovedRule["effect"]) =>
  rules.filter((rule) => rule.effect === effect).map(({ when }) => when);

export function starOf(number: number): Nakshatra {
  if (!Number.isInteger(number) || number < 1 || number > 27) {
    throw new RangeError(`not a nakshatra: ${number}`);
  }
  return number as Nakshatra;
}
