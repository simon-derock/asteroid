import { describePlaces, type FoundPlace, type Language } from "./detail.ts";
import { asWritten, LATER_WORD, OTHER_NAME, startingWith } from "./name-index.ts";
import type { PlaceData } from "./place-data.ts";
import { type Area, areasFrom } from "./place-table.ts";
import { type Complete, closeness, closenessLimit, keepBest, type Match } from "./ranking.ts";
import { hasTamil, lettersOf, soundOf, soundsTyped, withoutEnding } from "./sound.ts";

const DEFAULT_LIMIT = 10;
/** A shorter sound is one letter away from too many others. */
const SHORTEST_WITH_SLIP = 4;
/** `findPlaces` takes another spelling for the same name from this many sounds on. */
const SHORTEST_BY_SOUND = 5;
const TAMIL_COUNTRY = "India";
/** Below this, a complete name that only sounds alike says little: "che" is not a wish for Sé. */
const SHORTEST_COMPLETE_SOUND = 4;
const SOUND_LETTERS = "aiukstpmnrlv";

/** Decides about a name by its position in the index. */
type Test = (entry: number) => boolean;
const ANY: Test = () => true;

/** The text as the index stores names. */
interface Typed {
  readonly sounds: readonly string[];
  readonly written: string;
}

/**
 * Places for a text that is still being typed, best first. Empty when nothing fits.
 * `language` is the language of the result. The text may be in either script.
 *
 * A name fits when it begins with the sound of the text. src/places/ranking.ts orders them.
 * When there is room left in the list, two more kinds follow, in this order:
 * names whose area is typed after them, such as "Pudur Erode", and, if no complete name was
 * found, names that differ in one letter.
 */
export function searchPlaces(
  data: PlaceData,
  text: string,
  language: Language,
  limit: number = DEFAULT_LIMIT,
): readonly FoundPlace[] {
  const typed = typedText(text);
  const matches = beginningWith(data, typed, limit);
  const isWhole = ({ entry }: Match): boolean =>
    typed.sounds.some((sound) => completeness(data, entry, sound, typed.written) !== "no");
  if (matches.length < limit) addNew(matches, withAreaTyped(data, text, limit), limit);
  if (matches.length < limit && !matches.some(isWhole)) {
    addNew(matches, slippedFrom(data, typed, limit), limit);
  }
  return describeMatches(data, matches, language);
}

/**
 * Every place with exactly this name, in Tamil or English, best first. Empty when there is none.
 * Capitals, marks and spaces do not matter. When nothing is written like this, a name that sounds
 * the same counts, but only where that is hardly a guess: a long name in India, any Tamil name for
 * a place in India, because few have a recorded one, and a long Tamil name anywhere.
 */
export function findPlaces(
  data: PlaceData,
  name: string,
  language: Language,
): readonly FoundPlace[] {
  const sound = soundOf(lettersOf(name));
  const typed = { sounds: [sound], written: asWritten(name) };
  if (typed.written === "") return [];
  const { kinds, written } = data.index;
  const named: Match[] = [];
  soundingLike(data, named, typed, kinds.length, (entry) => kinds[entry] !== LATER_WORD);
  const exact = named.filter(({ entry }) => written[entry] === typed.written);
  if (exact.length > 0) return describeMatches(data, exact, language);
  const isLong = sound.length >= SHORTEST_BY_SOUND;
  const tamil = hasTamil(name);
  const alike = named.filter(({ place }) =>
    isInIndia(data, place) ? isLong || tamil : isLong && tamil,
  );
  return describeMatches(data, alike, language);
}

function isInIndia(data: PlaceData, place: number): boolean {
  const area = data.groups[data.groupOf[place] ?? 0]?.area;
  return area !== undefined && areasFrom(area).at(-1)?.english === TAMIL_COUNTRY;
}

function typedText(text: string): Typed {
  return { sounds: soundsTyped(text), written: asWritten(text) };
}

/** The best places with a name that begins like the text, or that lacks only its last vowel. */
function beginningWith(data: PlaceData, typed: Typed, limit: number, test = ANY): Match[] {
  const best: Match[] = [];
  for (const sound of typed.sounds) {
    if (sound !== "") {
      collect(data, best, limit, sound, typed.written, startingWith(data.index, sound), test);
      continue;
    }
    // Only an H so far. It is silent, so the letters have to tell.
    for (const entry of data.index.silentH) {
      if (test(entry)) keepBest(best, limit, matchOf(data, entry, sound, typed.written));
    }
  }
  // Only a text that ends in a vowel can be longer than the name it means.
  const sounds = typed.sounds.filter((sound) => withoutEnding(sound) !== sound);
  soundingLike(data, best, { ...typed, sounds }, limit, test);
  return best;
}

/** Adds the places whose whole name sounds like the text, apart from the vowels at the end. */
function soundingLike(
  data: PlaceData,
  best: Match[],
  typed: Typed,
  limit: number,
  test: Test,
): void {
  for (const sound of typed.sounds) {
    const range = startingWith(data.index, withoutEnding(sound));
    const same: Test = (entry) => soundsLike(data, entry, sound) && test(entry);
    collect(data, best, limit, sound, typed.written, range, same);
  }
}

/** The best places with a name that begins like the text after one letter is put right. */
function slippedFrom(data: PlaceData, typed: Typed, limit: number): Match[] {
  const best: Match[] = [];
  for (const sound of typed.sounds.flatMap(withOneSlip)) {
    collect(data, best, limit, sound, typed.written, startingWith(data.index, sound), ANY);
  }
  return best;
}

/**
 * Hot: one letter can fit 37,000 names. Most places are too small for the list, however well the
 * name fits, and this is seen without looking at a letter.
 */
function collect(
  data: PlaceData,
  best: Match[],
  limit: number,
  sound: string,
  written: string,
  [from, to]: readonly [number, number],
  test: Test,
): void {
  const { places, soundLengths, writtenLengths } = data.index;
  const [mostAsPart, mostAsWhole] = [closenessLimit(false), closenessLimit(true)];
  for (let entry = from; entry < to; entry++) {
    const canBeComplete =
      (soundLengths[entry] ?? 0) <= sound.length || writtenLengths[entry] === written.length;
    const most = (data.worth[places[entry] ?? 0] ?? 0) + (canBeComplete ? mostAsWhole : mostAsPart);
    if (most < (best[limit - 1]?.points ?? 0) || !test(entry)) continue;
    keepBest(best, limit, matchOf(data, entry, sound, written));
  }
}

function matchOf(data: PlaceData, entry: number, sound: string, written: string): Match {
  const { index, worth } = data;
  const place = index.places[entry] ?? 0;
  const asTyped = startsAsWritten(data, entry, written);
  const complete = completeness(data, entry, sound, written);
  const fit = closeness(index.kinds[entry] ?? 0, asTyped, complete);
  return { place, entry, points: (worth[place] ?? 0) + fit };
}

function completeness(data: PlaceData, entry: number, sound: string, written: string): Complete {
  const { index } = data;
  if (index.kinds[entry] === LATER_WORD) return "no";
  if (index.written[entry] === written) return "written";
  // "lon" is not yet Loni, but சிவகங்கை is Sivaganga.
  const nothingLeft = (index.sounds[entry]?.length ?? 0) <= sound.length;
  const longEnough = sound.length >= SHORTEST_COMPLETE_SOUND;
  return nothingLeft && longEnough && soundsLike(data, entry, sound) ? "sound" : "no";
}

function startsAsWritten(data: PlaceData, entry: number, written: string): boolean {
  return data.index.written[entry]?.startsWith(written) ?? false;
}

/** Whether a name has this sound, apart from the vowels at the end. */
function soundsLike(data: PlaceData, entry: number, sound: string): boolean {
  return withoutEnding(data.index.sounds[entry] ?? "") === withoutEnding(sound);
}

function addNew(matches: Match[], more: readonly Match[], limit: number): void {
  for (const match of more) {
    if (matches.length === limit) return;
    if (!matches.some((other) => other.place === match.place)) matches.push(match);
  }
}

/** Reads the last words as a taluk, district, state or country: "Pudur, Erode". */
function withAreaTyped(data: PlaceData, text: string, limit: number): readonly Match[] {
  const words = text.split(/[\s,]+/).filter((word) => word !== "");
  for (let split = words.length - 1; split > 0; split--) {
    const areas = areasTyped(data, words.slice(split).join(" "));
    if (areas.size === 0) continue;
    const inside = data.groups.map(({ area }) => areasFrom(area).some((one) => areas.has(one)));
    const isInside: Test = (entry) => {
      return inside[data.groupOf[data.index.places[entry] ?? 0] ?? 0] ?? false;
    };
    const name = words.slice(0, split).join(" ");
    const matches = beginningWith(data, typedText(name), limit, isInside);
    if (matches.length > 0) return matches;
  }
  return [];
}

function areasTyped(data: PlaceData, text: string): ReadonlySet<Area> {
  const sounds = [...soundsTyped(text)];
  // "Trichy" is no district, but it is the other name of a town that gave its name to one.
  const [from, to] = startingWith(data.index, sounds[0] ?? "\uffff");
  for (let entry = from; entry < to; entry++) {
    if (data.index.kinds[entry] !== OTHER_NAME) continue;
    if (!sounds.some((sound) => soundsLike(data, entry, sound))) continue;
    const place = data.index.places[entry] ?? 0;
    sounds.push(soundOf(lettersOf(data.english[place] ?? "")));
  }
  const named = data.areaNames.filter((name) => sounds.some((one) => name.sound.startsWith(one)));
  return new Set(named.map((name) => name.area));
}

/** Every sound that differs in one letter. The first letters may be wrong, but not the last. */
export function withOneSlip(sound: string): readonly string[] {
  if (sound.length < SHORTEST_WITH_SLIP) return [];
  const slips = new Set<string>();
  for (let i = 0; i < sound.length; i++) {
    const [before, letter, after] = [sound.slice(0, i), sound.charAt(i), sound.slice(i + 1)];
    for (const other of SOUND_LETTERS) slips.add(before + other + letter + after);
    if (after === "") break;
    slips.add(before + after);
    for (const other of SOUND_LETTERS) slips.add(before + other + after);
    if (after.length > 1) slips.add(before + after.charAt(0) + letter + after.slice(1));
  }
  slips.delete(sound);
  return [...slips];
}

function describeMatches(
  data: PlaceData,
  matches: readonly Match[],
  language: Language,
): readonly FoundPlace[] {
  const { index, others } = data;
  // A place found by another name says so, or the reader would wonder why Chennai is here.
  const otherNames = new Map<number, string>();
  for (const { place, entry } of matches) {
    if (index.kinds[entry] !== OTHER_NAME) continue;
    const name = others.get(place)?.find((other) => asWritten(other) === index.written[entry]);
    if (name && hasTamil(name) === (language === "ta")) otherNames.set(place, name);
  }
  const places = matches.map((match) => match.place);
  return describePlaces(data, places, language, otherNames);
}
