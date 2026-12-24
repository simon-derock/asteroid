import type { PlaceTable } from "./place-table.ts";
import { hasTamil, lettersOf, soundOf, tidyTamil, withoutHelper } from "./sound.ts";

/** How a name in the index belongs to its place. */
export const MAIN_NAME = 0;
export const OTHER_NAME = 1;
/** The rest of a name from its second or a later word, such as "Nagar" of "Anna Nagar". */
export const LATER_WORD = 2;

/** Every name of every place, in the order of its sound. */
export interface NameIndex {
  readonly sounds: readonly string[];
  /** The same names as written, without spaces, marks and capitals. */
  readonly written: readonly string[];
  readonly places: Int32Array;
  readonly kinds: Uint8Array;
  /** Positions of the names that begin with H, which has no sound there. */
  readonly silentH: readonly number[];
  /** The lengths again, because reading them from the texts makes the hot loop five times slower. */
  readonly soundLengths: Uint8Array;
  readonly writtenLengths: Uint8Array;
}

interface Name {
  readonly sound: string;
  readonly written: string;
  readonly place: number;
  readonly kind: number;
}

export function nameIndex(table: PlaceTable): NameIndex {
  const names: Name[] = [];
  for (const [place, english] of table.english.entries()) {
    addName(names, place, MAIN_NAME, english);
    const tamil = table.tamil[place];
    if (tamil) addName(names, place, MAIN_NAME, tamil);
    // இலண்டன் and லண்டன்: the first letter only helps to say the second.
    if (tamil && withoutHelper(tamil) !== tamil) {
      addName(names, place, MAIN_NAME, withoutHelper(tamil));
    }
    for (const other of table.others.get(place) ?? []) addName(names, place, OTHER_NAME, other);
  }
  names.sort((a, b) => (a.sound < b.sound ? -1 : a.sound > b.sound ? 1 : a.place - b.place));
  const silentH = [...names.keys()].filter((entry) => /^[hஹ]/.test(names[entry]?.written ?? ""));
  return {
    silentH,
    sounds: names.map((name) => name.sound),
    written: names.map((name) => name.written),
    places: Int32Array.from(names, (name) => name.place),
    kinds: Uint8Array.from(names, (name) => name.kind),
    soundLengths: Uint8Array.from(names, (name) => name.sound.length),
    writtenLengths: Uint8Array.from(names, (name) => name.written.length),
  };
}

function addName(names: Name[], place: number, kind: number, name: string): void {
  const letters = lettersOf(name);
  const written = hasTamil(name) ? asWritten(name) : letters.replaceAll(" ", "");
  names.push({ sound: soundOf(letters), written, place, kind });
  if (kind === OTHER_NAME) return;
  for (let at = letters.indexOf(" "); at >= 0; at = letters.indexOf(" ", at + 1)) {
    const rest = letters.slice(at + 1);
    names.push({
      sound: soundOf(rest),
      written: rest.replaceAll(" ", ""),
      place,
      kind: LATER_WORD,
    });
  }
}

/** A name in its own script, without what people leave out or type differently. */
export function asWritten(name: string): string {
  const latin = lettersOf(name).replaceAll(" ", "");
  const tamil = tidyTamil(name).replace(/[^\u0b80-\u0bff]/g, "");
  return tamil === "" ? latin : tamil;
}

/** The part of the index that starts with a sound, as `[from, to)`. */
export function startingWith(index: NameIndex, sound: string): readonly [number, number] {
  return [firstFrom(index.sounds, sound), firstFrom(index.sounds, `${sound}\uffff`)];
}

function firstFrom(sounds: readonly string[], wanted: string): number {
  let low = 0;
  let high = sounds.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if ((sounds[middle] ?? "") < wanted) low = middle + 1;
    else high = middle;
  }
  return low;
}
