import { LATER_WORD, OTHER_NAME } from "./name-index.ts";
import { areasFrom, type PlaceTable } from "./place-table.ts";

// Which place people mean when several fit. One point stands for ten times as many people.

/** A village at home comes before a middle-sized town abroad. */
const AT_HOME = 2;
const IN_INDIA = 0.5;
/** Spelled as typed: "the" finds Theni before Delhi, although both begin with the same sound. */
const AS_TYPED = 2;
/** Nothing is left to type: "pudur" finds the villages called Pudur before Pudurpalaiyam. */
const COMPLETE = 3;
/** The same for another spelling or script. Puttur is a likely answer to "pudur", but not the first. */
const COMPLETE_BY_SOUND = 1.5;
const BY_OTHER_NAME = -1;
const BY_LATER_WORD = -2;

const HOME: ReadonlySet<string> = new Set(["Tamil Nadu", "Puducherry"]);
const HOME_COUNTRY = "India";

/** The points of each place before a name is compared: its size, and more when it is close to home. */
export function worthOfPlaces(table: PlaceTable): Float64Array {
  const bonus = table.groups.map(({ area }) => {
    const [country, state] = [...areasFrom(area)].reverse();
    if (country?.english !== HOME_COUNTRY) return 0;
    return state && HOME.has(state.english) ? AT_HOME : IN_INDIA;
  });
  return Float64Array.from(table.groupOf, (group, place) => {
    return (table.size[place] ?? 0) / 10 + (bonus[group] ?? 0);
  });
}

/** The most that `closeness` can give, when it is known whether the name can be complete. */
export function closenessLimit(canBeComplete: boolean): number {
  return AS_TYPED + (canBeComplete ? COMPLETE : 0);
}

/** The points for how well a name fits. */
export function closeness(kind: number, asTyped: boolean, complete: Complete): number {
  return (
    (complete === "written" ? COMPLETE : complete === "sound" ? COMPLETE_BY_SOUND : 0) +
    (asTyped ? AS_TYPED : 0) +
    (kind === OTHER_NAME ? BY_OTHER_NAME : 0) +
    (kind === LATER_WORD ? BY_LATER_WORD : 0)
  );
}

/** Whether the text is the complete name, letter by letter or by its sound. */
export type Complete = "written" | "sound" | "no";

export interface Match {
  readonly place: number;
  /** The position in the name index. */
  readonly entry: number;
  readonly points: number;
  /** The text is a complete name of the place, even if another of its names fits better. */
  readonly whole: boolean;
}

/**
 * Puts a match in its position among the best ones. A place appears once, with its best name. Of
 * equal ones the first in the alphabet of sounds wins, so the same text always gives the same list.
 */
export function keepBest(best: Match[], limit: number, match: Match): void {
  const lowest = best[limit - 1];
  if (lowest && !isBetter(match, lowest)) return;
  const same = best.findIndex((other) => other.place === match.place);
  const known = best[same];
  if (known) {
    const whole = known.whole || match.whole;
    if (!isBetter(match, known)) {
      best[same] = { ...known, whole };
      return;
    }
    best.splice(same, 1);
    match = { ...match, whole };
  }
  const worse = best.findIndex((other) => isBetter(match, other));
  best.splice(worse < 0 ? best.length : worse, 0, match);
  if (best.length > limit) best.pop();
}

function isBetter(one: Match, other: Match): boolean {
  return one.points > other.points || (one.points === other.points && one.entry < other.entry);
}
