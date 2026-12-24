import type { PlaceChoice } from "../present/contract.ts";
import type { Draft } from "./draft.ts";
import type { Line } from "./line.ts";
import type { Meaning } from "./result.ts";

const meaningOf = (place: PlaceChoice): Meaning => ({ kind: "place", place });

/** The place the question names. When several places have the name, the user chooses. */
export function readPlace(line: Line, draft: Draft): PlaceChoice | undefined {
  const used: number[] = [];
  const all = new Map<string, PlaceChoice>();
  for (let at = 0; at < line.items.length; at += 1) {
    const found = line.sense(at, "places");
    if (!found) continue;
    const told = toldApart(line, at, found.places);
    const not = line.denial(told.used);
    if (not !== undefined) {
      draft.leaveOut([...told.used, not], "boardCannotHold");
      continue;
    }
    line.take(told.used);
    used.push(...told.used);
    for (const place of told.places) all.set(place.id, place);
  }
  const places = [...all.values()];
  if (places.length === 0) return undefined;
  const chosen = draft.choose("place", used, places.map(meaningOf));
  const place = chosen === undefined ? undefined : places[chosen];
  if (place) draft.understand(used, meaningOf(place));
  return place;
}

/** "Salem, Tamil Nadu": the words after a place keep only the places they describe. */
function toldApart(line: Line, at: number, named: readonly PlaceChoice[]) {
  const used = [at];
  let places = named;
  for (let next = at + 1; next < line.items.length; next += 1) {
    const item = line.items[next];
    if (!item || line.isTaken(next)) break;
    if (line.mark(next) === "comma") continue;
    const zone = line.sense(next, "region")?.zone;
    const word = folded(item.text);
    const fits = places.filter((place) =>
      zone ? place.zone === zone : item.senses.length === 0 && folded(place.detail).includes(word),
    );
    if (fits.length === 0) break;
    places = fits;
    used.push(next);
  }
  return { places, used };
}

const folded = (text: string): string =>
  text.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();
