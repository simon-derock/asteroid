import type { PlaceChoice } from "../present/contract.ts";
import type { Draft } from "./draft.ts";
import type { Line } from "./line.ts";
import type { PlaceMatch } from "./places.ts";
import type { Meaning } from "./result.ts";

/** Ten times as many people: Madurai is the city, not one of the two villages. */
const CLEARLY_MORE = 1;
const MOST_CHOICES = 5;
/** About 10,000 people in Tamil Nadu, or 300,000 elsewhere in India. */
const WELL_KNOWN = 6;

const meaningOf = (place: PlaceChoice): Meaning => ({ kind: "place", place });

/** The place the question names. When it could be several, the user chooses. */
export function readPlace(line: Line, draft: Draft): PlaceChoice | undefined {
  const used: number[] = [];
  const all = new Map<string, PlaceMatch>();
  let certain = true;
  for (let at = 0; at < line.items.length; at += 1) {
    const found = line.sense(at, "places");
    if (!found) continue;
    const told = toldApart(line, at, found.matches);
    const not = line.denial(told.used);
    if (not !== undefined) {
      draft.leaveOut([...told.used, not], "boardCannotHold");
      continue;
    }
    line.take(told.used);
    used.push(...told.used);
    const likely = likelyOnes(told.matches);
    // "Green" is a town in Ohio and "Run" a village, but hardly without an "in" before them.
    const isSure = ({ worth, written }: PlaceMatch) =>
      written && (found.named || told.used.length > 1 || worth >= WELL_KNOWN);
    certain &&= likely.every(isSure);
    for (const match of likely) all.set(match.place.id, match);
  }
  const places = [...all.values()].map(({ place }) => place);
  const options = places.map(meaningOf);
  const chosen = draft.choose("place", used, options, certain);
  const place = chosen === undefined ? undefined : places[chosen];
  if (place) draft.understand(used, meaningOf(place));
  return place;
}

function likelyOnes(matches: readonly PlaceMatch[]): readonly PlaceMatch[] {
  const most = Math.max(...matches.map(({ worth }) => worth));
  return matches.filter(({ worth }) => worth > most - CLEARLY_MORE).slice(0, MOST_CHOICES);
}

/** "Salem, Tamil Nadu": the words after a place keep only the places they describe. */
function toldApart(line: Line, at: number, named: readonly PlaceMatch[]) {
  const used = [at];
  let matches = named;
  for (let next = at + 1; next < line.items.length; next += 1) {
    const item = line.items[next];
    if (!item || line.isTaken(next)) break;
    if (line.mark(next) === "comma") continue;
    const zone = line.sense(next, "region")?.zone;
    const word = folded(item.text);
    // Ontario is itself a town in California, but after London it says which London.
    const canDescribe = item.senses.every(({ is }) => is === "places");
    const fits = matches.filter(({ place }) =>
      zone ? place.zone === zone : canDescribe && folded(place.detail).includes(word),
    );
    if (fits.length === 0) break;
    matches = fits;
    used.push(next);
  }
  return { matches, used };
}

const folded = (text: string): string =>
  text.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();
