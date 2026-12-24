import { asWritten, LATER_WORD } from "../name-index.ts";
import type { PlaceData } from "../place-data.ts";
import { type Complete, closeness, type Match } from "../ranking.ts";
import { soundsTyped, withoutEnding } from "../sound.ts";

// Looks at every name of every place and sorts all that fit. Slow and easy to check, so tests
// compare the real search with it. Covers names typed without an area behind them.

/** Positions of the best places in the data. */
export function slowSearch(data: PlaceData, text: string, limit: number): readonly number[] {
  const typed = soundsTyped(text);
  const written = asWritten(text);
  const isLike = (sound: string, name: string): boolean =>
    withoutEnding(sound) === withoutEnding(name);

  const exact = ordered(data, written, (name, entry) => {
    const begins = typed.some((sound) =>
      sound === "" ? /^[hஹ]/.test(data.index.written[entry] ?? "") : name.startsWith(sound),
    );
    const whole = typed.some(
      (sound) => sound.length >= 4 && name.length <= sound.length && isLike(sound, name),
    );
    return { fits: begins || typed.some((sound) => sound !== "" && isLike(sound, name)), whole };
  });
  const chosen = exact.places.slice(0, limit);
  if (chosen.length === limit || exact.hasWhole) return chosen;
  const slipped = ordered(data, written, (name) => {
    const lengths = typed.flatMap((sound) => lengthsAfterSlip(sound, name));
    return { fits: lengths.length > 0, whole: lengths.includes(name.length) && name.length >= 4 };
  });
  return [...new Set([...chosen, ...slipped.places])].slice(0, limit);
}

function ordered(
  data: PlaceData,
  written: string,
  judge: (name: string, entry: number) => { readonly fits: boolean; readonly whole: boolean },
): { readonly places: readonly number[]; readonly hasWhole: boolean } {
  const { index } = data;
  const best = new Map<number, Match>();
  let hasWhole = false;
  for (const [entry, name] of index.sounds.entries()) {
    const { fits, whole } = judge(name, entry);
    if (!fits) continue;
    const kind = index.kinds[entry] ?? 0;
    let complete: Complete = "no";
    if (kind !== LATER_WORD && whole) complete = "sound";
    if (kind !== LATER_WORD && index.written[entry] === written) complete = "written";
    if (complete !== "no") hasWhole = true;
    const asTyped = index.written[entry]?.startsWith(written) ?? false;
    const place = index.places[entry] ?? 0;
    const points = (data.worth[place] ?? 0) + closeness(kind, asTyped, complete);
    const known = best.get(place);
    if (!known || known.points < points)
      best.set(place, { place, entry, points, whole: complete !== "no" });
  }
  const sorted = [...best.values()].sort((a, b) => b.points - a.points || a.entry - b.entry);
  return { places: sorted.map((match) => match.place), hasWhole };
}

/**
 * The lengths of every beginning of `name` that is `sound` with one letter added, left out,
 * changed or swapped with the next one. The last letter has to be right.
 */
export function lengthsAfterSlip(sound: string, name: string): readonly number[] {
  if (sound.length < 4 || name.startsWith(sound)) return [];
  const lengths: number[] = [];
  for (let i = 0; i < sound.length && name.startsWith(sound.slice(0, i)); i++) {
    const [letter, rest, after] = [sound.charAt(i), sound.slice(i + 1), name.slice(i)];
    if (after.slice(1).startsWith(letter + rest)) lengths.push(sound.length + 1);
    if (rest === "") break;
    if (after.startsWith(rest)) lengths.push(sound.length - 1);
    if (after.slice(1).startsWith(rest)) lengths.push(sound.length);
    const swapped = rest.charAt(0) + letter + rest.slice(1);
    if (rest.length > 1 && after.startsWith(swapped)) lengths.push(sound.length);
  }
  return lengths;
}
