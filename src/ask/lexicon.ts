import { type Ending, latinSounds, latinStems, type Stem, tamilStems } from "./endings.ts";
import { BOARD_CHARTS, type Names, type Spellings } from "./names.ts";
import type { HouseNumber, Sense } from "./sense.ts";
import { looseSounds, soundsOf, tidyTamil } from "./tamil.ts";
import type { Script } from "./text.ts";
import { WORDS } from "./words.ts";

/** A word that the lists know, with the endings that were taken off to find it. */
export interface Meaning {
  readonly senses: readonly Sense[];
  readonly endings: readonly Ending[];
  /** How much of the word is left without its endings. Set when some were taken off. */
  readonly stemLength?: number;
}

/** One word of a question, already tidied. */
export interface Word {
  readonly script: Script;
  readonly word: string;
}

/** A listed word that may have been meant, with the endings that were typed after it. */
export interface Near {
  readonly word: string;
  readonly endings: readonly Ending[];
}

export interface Lexicon {
  /** Known exactly as typed, apart from endings. */
  exact(word: Word): Meaning | undefined;
  /** Known by sound: Sukkiran for Sukran, சணி for சனி. */
  bySound(word: Word): Meaning | undefined;
  /** The longest phrase at the start of `words`, with the number of words it takes. */
  phrase(words: readonly Word[]): (Meaning & { readonly length: number }) | undefined;
  /** Words from the lists that differ by a slip of the finger, the closest first. */
  near(word: Word): readonly Near[];
}

/** Sounds shorter than this are too easily another word. */
const SHORTEST_BY_SOUND = 4;
const MOST_NEAR = 3;
/** Names with one fixed spelling. By sound, "reaching" would be "rising" and "marsh" Mars. */
const ENGLISH = new Set(
  (
    "sun moon mars mercury jupiter venus saturn ascendant asc rising aries taurus gemini cancer " +
    "leo virgo libra scorpio sagittarius capricorn aquarius pisces"
  ).split(" "),
);
/** "Weddings" is "wedding", but "thus" is not Thursday. */
const SHORTEST_PLURAL = 6;

/** A listed word that a typing slip may have hidden. `stem` is in the form of `stemsOf`. */
interface Slip {
  readonly word: string;
  readonly script: Script;
  readonly stem: string;
  /** Romanised Tamil takes Tamil endings; English does not. */
  readonly takesEndings: boolean;
  readonly sense: Sense;
}

interface Phrase {
  readonly words: readonly string[];
  readonly sense: Sense;
}

class Table {
  readonly #senses = new Map<string, Sense[]>();

  add(key: string, sense: Sense): void {
    const known = this.#senses.get(key) ?? [];
    if (!known.some((one) => JSON.stringify(one) === JSON.stringify(sense))) known.push(sense);
    this.#senses.set(key, known);
  }

  get(key: string): readonly Sense[] | undefined {
    return this.#senses.get(key);
  }
}

export function lexiconOf(names: Names): Lexicon {
  const exact = new Table();
  const romanised = new Table();
  const loose = new Table();
  const phrases = new Map<string, Phrase[]>();
  const slips: Slip[] = [];

  const add = (typed: string, sense: Sense, byLatinSound: boolean) => {
    const words = typed.split(" ").map(wordOf);
    const [first] = words;
    if (first === undefined) return;
    if (words.length > 1) {
      const key = phraseKey(first);
      const list = phrases.get(key) ?? [];
      list.push({ words: words.map(phraseKey), sense });
      phrases.set(key, list);
      return;
    }
    const stem = { script: first.script, word: bare(first) };
    const isEnglish = first.script === "latin" && ENGLISH.has(first.word);
    const takesEndings = first.script === "tamil" || (byLatinSound && !isEnglish);
    exact.add(stemKey(stem), sense);
    if (takesEndings) romanised.add(stemKey(stem), sense);
    // அரை is "half" and ஆறு is six: numbers are too short to tell apart by sound.
    if (takesEndings && !(first.script === "tamil" && sense.is === "number")) {
      loose.add(soundKey(stem), sense);
    }
    if (canBeMeant(sense)) {
      slips.push({ word: typed, script: first.script, stem: stem.word, takesEndings, sense });
    }
  };

  for (const [typed, sense] of namedWords(names)) add(typed, sense, true);
  for (const [typed, sense] of plainNames(names)) add(typed, sense, false);
  for (const [sense, list] of WORDS) {
    const [plain = "", romanised = ""] = list.split("~");
    for (const typed of listed(plain)) add(typed, sense, false);
    for (const typed of listed(romanised)) add(typed, sense, true);
  }

  const plural = ({ script, word }: Word): Meaning | undefined => {
    const isPlural = script === "latin" && word.length >= SHORTEST_PLURAL && word.endsWith("s");
    const senses = isPlural ? exact.get(word.slice(0, -1)) : undefined;
    return senses && { senses, endings: [] };
  };
  const first = (word: Word, sensesOf: (stem: Stem) => readonly Sense[] | undefined) => {
    for (const stem of stemsOf(word)) {
      const senses = sensesOf(stem);
      if (senses) return { senses, endings: stem.endings, stemLength: stem.stem.length };
    }
    return undefined;
  };

  return {
    exact: (word) =>
      first(word, ({ stem, endings }) => {
        // English words end in -il, -um and -ai too, so only Tamil words lose those.
        const table = word.script === "latin" && endings.length > 0 ? romanised : exact;
        return table.get(stemKey({ script: word.script, word: stem }));
      }) ?? plural(word),
    bySound: (word) =>
      first(word, ({ stem }) => {
        const key = soundKey({ script: word.script, word: stem });
        return key.length >= SHORTEST_BY_SOUND ? loose.get(key) : undefined;
      }),
    phrase: (words) => longestPhrase(phrases, words),
    near: (word) => nearest(slips, word),
  };
}

function listed(words: string): readonly string[] {
  return words
    .split(",")
    .map((word) => word.trim())
    .filter((word) => word !== "");
}

/** Reads a listed word the way a typed one is read. */
function wordOf(typed: string): Word {
  const tamil = /\p{Script=Tamil}/u.test(typed);
  return tamil
    ? { script: "tamil", word: tidyTamil(typed) }
    : { script: "latin", word: typed.toLowerCase() };
}

/** Taking endings off works on sounds for Tamil and on letters for Latin. */
function stemsOf({ script, word }: Word) {
  if (script === "tamil") return tamilStems(soundsOf(word));
  return script === "latin" ? latinStems(word) : [{ stem: word, endings: [] }];
}

/** The whole word in the form that `stemsOf` gives: sounds for Tamil, letters for Latin. */
const bare = ({ script, word }: Word): string => (script === "tamil" ? soundsOf(word) : word);
/** Keys take a bare word. A Tamil and a Latin key never meet, because their letters are apart. */
const stemKey = ({ script, word }: Word): string => (script === "tamil" ? `\u0b95${word}` : word);
const soundKey = ({ script, word }: Word): string =>
  script === "tamil" ? `\u0b95${looseSounds(word)}` : latinSounds(word);
/** Phrases compare Tamil by sound, without linking letters, and Latin by letter. */
const phraseKey = (word: Word): string => {
  const stem = { script: word.script, word: bare(word) };
  return word.script === "tamil"
    ? soundKey(stem).replace(/([aeiouYWyl])[kcTp]$/, "$1")
    : stemKey(stem);
};

function longestPhrase(phrases: ReadonlyMap<string, readonly Phrase[]>, words: readonly Word[]) {
  const [first] = words;
  if (first === undefined) return undefined;
  const last = (word: Word): ReadonlyMap<string, readonly Ending[]> =>
    word.script === "tamil"
      ? new Map(
          [...tamilStems(soundsOf(word.word))]
            .reverse()
            .map(
              ({ stem, endings }) => [soundKey({ script: "tamil", word: stem }), endings] as const,
            ),
        )
      : new Map([[phraseKey(word), []]]);
  let best: { senses: Sense[]; endings: readonly Ending[]; length: number } | undefined;
  for (const { words: wanted, sense } of phrases.get(phraseKey(first)) ?? []) {
    const { length } = wanted;
    const final = words[length - 1];
    if (final === undefined || length < (best?.length ?? 0)) continue;
    const startFits = wanted.slice(0, -1).every((key, at) => {
      const word = words[at];
      return word !== undefined && phraseKey(word) === key;
    });
    const endings = startFits ? last(final).get(wanted[length - 1] ?? "") : undefined;
    if (endings === undefined) continue;
    if (best?.length === length) best.senses.push(sense);
    else best = { senses: [sense], endings, length };
  }
  return best;
}

/** Names of Tamil things, in either script. Their Latin forms are compared by sound. */
function* namedWords(names: Names): Iterable<readonly [string, Sense]> {
  for (const [piece, spellings] of Object.entries(names.pieces)) {
    const sense: Sense = { is: "piece", piece: piece as keyof Names["pieces"] };
    for (const typed of piece === "lagnam" ? withAdjectives(spellings) : spellings) {
      yield [typed, sense];
    }
  }
  yield* numbered(Object.values(names.signs).map(withAdjectives), (sign) => ({
    is: "sign",
    sign: sign as HouseNumber,
  }));
  yield* numbered(names.nakshatras, (nakshatra) => ({ is: "nakshatra", nakshatra }));
  yield* numbered(names.tamilMonths, (month) => ({ is: "tamilMonth", month }));
  for (const [chart, spellings] of Object.entries(names.charts)) {
    const board = BOARD_CHARTS.find((one) => one === chart);
    // "Rasi" names both the first chart and any sign, so `words.ts` has it.
    if (board === "D1") continue;
    for (const typed of withAdjectives(spellings)) {
      yield [typed, board ? { is: "chart", chart: board } : { is: "beyond", what: "chart" }];
    }
  }
}

function* plainNames(names: Names): Iterable<readonly [string, Sense]> {
  yield* numbered(names.calendarMonths, (month) => ({ is: "month", month }));
  yield* numbered(names.weekdays, (weekday) => ({ is: "weekday", weekday }));
  for (const [typed, sense] of numbered(names.weekdays, (weekday) => ({
    is: "weekday",
    weekday,
    every: true,
  }))) {
    if (/day$/i.test(typed)) yield [`${typed}s`, sense];
  }
}

function* numbered(
  lists: readonly Spellings[],
  senseOf: (number: number) => Sense,
): Iterable<readonly [string, Sense]> {
  for (const [at, spellings] of lists.entries()) {
    for (const typed of spellings) yield [typed, senseOf(at + 1)];
  }
}

/** Before a noun மீனம் becomes மீன, as in மீன லக்னம், and Meenam becomes Meena. */
function withAdjectives(spellings: Spellings): Spellings {
  return spellings.flatMap((typed) => {
    if (typed.endsWith("ம்")) return [typed, typed.slice(0, -2)];
    return /[a-z]am$/.test(typed) ? [typed, typed.slice(0, -1)] : [typed];
  });
}

/** Only words that carry the question are worth offering as "did you mean". */
function canBeMeant(sense: Sense): boolean {
  switch (sense.is) {
    case "piece":
    case "sign":
    case "chart":
    case "month":
    case "tamilMonth":
    case "nakshatra":
    case "weekday":
    case "feast":
    case "unit":
    case "which":
    case "dayPart":
    case "houseWord":
    case "venture":
    case "begin":
    case "dayFromToday":
      return true;
    default:
      return false;
  }
}

function nearest(slips: readonly Slip[], { script, word }: Word): readonly Near[] {
  // One word for each meaning: the choice is between Meenam and Mithunam, not Meena and Meenam.
  const best = new Map<string, Near & { readonly steps: number }>();
  for (const { stem, endings } of stemsOf({ script, word })) {
    const allowed = stem.length >= 8 ? 2 : stem.length >= 4 ? 1 : 0;
    for (const slip of slips) {
      if (slip.script !== script || (endings.length > 0 && !slip.takesEndings)) continue;
      if (Math.abs(slip.stem.length - stem.length) > allowed) continue;
      const steps = slipsBetween(stem, slip.stem, allowed);
      const meaning = JSON.stringify(slip.sense);
      if (steps <= allowed && steps < (best.get(meaning)?.steps ?? allowed + 1)) {
        best.set(meaning, { word: slip.word, endings, steps });
      }
    }
  }
  return [...best.values()]
    .sort((a, b) => a.steps - b.steps)
    .slice(0, MOST_NEAR)
    .map(({ word: listed, endings }) => ({ word: listed, endings }));
}

/** Letters added, left out, replaced or swapped with their neighbour. Stops counting past `most`. */
export function slipsBetween(a: string, b: string, most: number): number {
  let before: number[] = [];
  let row = Array.from({ length: b.length + 1 }, (_, at) => at);
  for (let i = 1; i <= a.length; i += 1) {
    const next = [i];
    for (let j = 1; j <= b.length; j += 1) {
      const same = a[i - 1] === b[j - 1];
      let steps = Math.min(at(row, j) + 1, at(next, j - 1) + 1, at(row, j - 1) + (same ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        steps = Math.min(steps, at(before, j - 2) + 1);
      }
      next.push(steps);
    }
    if (Math.min(...next) > most) return most + 1;
    before = row;
    row = next;
  }
  return at(row, b.length);
}

function at(row: readonly number[], index: number): number {
  return row[index] ?? Number.POSITIVE_INFINITY;
}
