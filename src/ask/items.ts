import { type Ending, latinStems, loneEnding, tamilStems } from "./endings.ts";
import type { Lexicon, Meaning, Near, Word } from "./lexicon.ts";
import { BOARD_CHARTS } from "./names.ts";
import type { FindPlaces } from "./places.ts";
import type { Sense } from "./sense.ts";
import { soundsOf, wordOfSounds } from "./tamil.ts";
import { type Script, type Span, type Token, tokensOf } from "./text.ts";

/** One word or phrase of the question with everything it can mean. No senses means unknown. */
export interface Item extends Span {
  readonly senses: readonly Sense[];
  readonly endings: readonly Ending[];
  /** The word itself, for questions about its spelling. Empty for marks and numbers. */
  readonly word?: Word;
}

/** Words the user has corrected, by the position they start at. */
export type Respelled = ReadonlyMap<number, Near>;

type WordToken = Extract<Token, { kind: "word" }>;

/** An item while words are still being joined, split and looked up. */
interface Slot extends Item {
  readonly tokens: readonly WordToken[];
}

const LONGEST_PHRASE = 7;
const LONGEST_PLACE = 4;
const SHORTEST_PART = 3;
/** A shorter name sounds like too many others. */
const SHORTEST_BY_SOUND = 5;
const SHORTEST_LATIN_PART = 4;
/** Longer words are not two or three words without a gap. */
const LONGEST_JOINED = 40;
const LATIN_ENDINGS: Readonly<Record<string, readonly Ending[]>> = {
  st: ["ordinal"],
  nd: ["ordinal"],
  rd: ["ordinal"],
  th: ["ordinal"],
  aam: ["ordinal"],
  vadhu: ["ordinal"],
  vathu: ["ordinal"],
  il: ["in"],
  ila: ["in"],
  la: ["in"],
  le: ["in"],
};

export function itemsOf(
  text: string,
  lexicon: Lexicon,
  findPlaces: FindPlaces,
  respelled: Respelled,
): readonly Item[] {
  const slots = slotsOf(text, lexicon, respelled);
  const placed = withPlaces(slots, text, findPlaces);
  const heard = placed.map((slot) => known(slot, lexicon.bySound));
  const joined = withJoinedWords(heard, text, lexicon, findPlaces);
  const split = joined.flatMap((slot) => splitWord(slot, lexicon));
  return split.map((slot, at) => withPlaceBySound(slot, split[at - 1], text, findPlaces));
}

const isUnknown = (slot: Slot): boolean => slot.senses.length === 0;

function slotsOf(text: string, lexicon: Lexicon, respelled: Respelled): Slot[] {
  const tokens = tokensOf(text)
    .filter((token) => token.kind !== "mark" || token.mark !== "quiet")
    .flatMap((token) => withoutEnding(token, lexicon));
  const slots: Slot[] = [];
  let at = 0;
  while (at < tokens.length) {
    const read = slotAt(tokens, at, lexicon, respelled);
    at += read.length;
    const lone = endingsAt(tokens, at, read.slot, lexicon);
    at += lone.length;
    const last = tokens[at - 1];
    slots.push(
      span(text, read.slot.start, last?.end ?? read.slot.end, {
        ...read.slot,
        endings: [...read.slot.endings, ...lone.endings],
      }),
    );
  }
  return slots;
}

/** Cuts 11ஆம்வீட்டில் into 11, ஆம் and வீட்டில், and 11ல்குரு into 11, ல் and குரு. */
function withoutEnding(token: Token, lexicon: Lexicon): readonly Token[] {
  if (token.kind !== "word" || token.script !== "tamil" || !token.glued) return [token];
  const ending = /^(?:ஆம்|ம்|ஆவது|வது|இல்|ல்)/.exec(token.word)?.[0] ?? "";
  const rest = token.word.slice(ending.length);
  if (ending === "" || !token.text.endsWith(rest) || !lexicon.exact({ ...token, word: rest })) {
    return [token];
  }
  const cut = token.text.length - rest.length;
  const middle = token.start + cut;
  return [
    { ...token, word: ending, text: token.text.slice(0, cut), end: middle },
    { ...token, word: rest, text: token.text.slice(cut), start: middle },
  ];
}

function span(text: string, start: number, end: number, slot: Omit<Slot, keyof Span>): Slot {
  const { senses, endings, tokens, word } = slot;
  const common = { text: text.slice(start, end), start, end, senses, endings, tokens };
  return word ? { ...common, word } : common;
}

interface Read {
  readonly slot: Slot;
  readonly length: number;
}

function slotAt(
  tokens: readonly Token[],
  at: number,
  lexicon: Lexicon,
  respelled: Respelled,
): Read {
  const token = tokens[at];
  if (token === undefined) throw new RangeError(`no token at ${at}`);
  const { text, start, end } = token;
  const plain = { text, start, end, endings: [], tokens: [] };
  switch (token.kind) {
    case "mark":
      return { slot: { ...plain, senses: [senseOfMark(token.mark)] }, length: 1 };
    case "number": {
      const { value, padded } = token;
      const clock24 = padded || (value > 12 && value <= 24);
      const sense: Sense = { is: "number", value, ...(clock24 ? { clock24 } : {}) };
      return { slot: { ...plain, senses: [sense] }, length: 1 };
    }
    case "clock": {
      const { hour, minute, padded } = token;
      const clock24 = padded || hour > 12 || hour === 0;
      const sense: Sense = { is: "clock", hour, minute, ...(clock24 ? { clock24 } : {}) };
      return { slot: { ...plain, senses: [sense] }, length: 1 };
    }
    case "date": {
      const { parts, yearFirst } = token;
      return { slot: { ...plain, senses: [{ is: "writtenDate", parts, yearFirst }] }, length: 1 };
    }
    case "word":
      return wordAt(tokens, at, token, lexicon, respelled);
  }
}

function senseOfMark(mark: "comma" | "stop" | "dash" | "and" | "quiet"): Sense {
  if (mark === "and") return { is: "link", link: "and", side: "pre" };
  return { is: "mark", mark: mark === "quiet" ? "stop" : mark };
}

function wordAt(
  tokens: readonly Token[],
  at: number,
  token: WordToken,
  lexicon: Lexicon,
  respelled: Respelled,
): Read {
  const { start } = token;
  const slot = (found: Meaning, end: number, used: readonly WordToken[]): Slot => ({
    text: "",
    start,
    end,
    senses: found.senses,
    endings: found.endings,
    word: { script: token.script, word: token.word },
    tokens: used,
  });
  const corrected = respelled.get(start);
  if (corrected) {
    const script = /\p{Script=Tamil}/u.test(corrected.word) ? "tamil" : "latin";
    const senses = lexicon.exact({ script, word: corrected.word.toLowerCase() })?.senses ?? [];
    return { slot: slot({ senses, endings: corrected.endings }, token.end, [token]), length: 1 };
  }
  const code = chartCodeAt(tokens, at);
  if (code) {
    return { slot: slot({ senses: [code.sense], endings: [] }, code.end, []), length: code.length };
  }
  const run = wordsFrom(tokens, at);
  const phrase = lexicon.phrase(run.map((one) => one.token));
  if (phrase) {
    const used = run.slice(0, phrase.length);
    const last = used.at(-1);
    return {
      slot: slot(phrase, last?.token.end ?? token.end, []),
      length: (last?.at ?? at) - at + 1,
    };
  }
  if (isPoliteMay(tokens, at)) {
    return { slot: slot({ senses: [{ is: "filler" }], endings: [] }, token.end, []), length: 1 };
  }
  const found = lexicon.exact(token) ?? { senses: [], endings: [] };
  return { slot: slot(found, token.end, [token]), length: 1 };
}

/** The words from here on. A hyphen inside a phrase does not end it: c-section. */
function wordsFrom(tokens: readonly Token[], from: number) {
  const run: { readonly token: WordToken; readonly at: number }[] = [];
  for (let at = from; run.length < LONGEST_PHRASE; at += 1) {
    const token = tokens[at];
    if (token?.kind === "word") run.push({ token, at });
    else if (token?.kind !== "mark" || token.mark !== "dash" || !token.glued) break;
  }
  return run;
}

/** D1, D-9 and `டி10`. */
function chartCodeAt(tokens: readonly Token[], at: number) {
  const letter = tokens[at];
  if (letter?.kind !== "word" || !(letter.word === "d" || letter.word === "டி")) return undefined;
  const next = tokens[at + 1];
  const dash = next?.kind === "mark" && next.mark === "dash" ? 1 : 0;
  const number = tokens[at + 1 + dash];
  if (number?.kind !== "number") return undefined;
  const chart = BOARD_CHARTS.find((one) => one === `D${number.value}`);
  const sense: Sense = chart ? { is: "chart", chart } : { is: "beyond", what: "chart" };
  return { sense, end: number.end, length: 2 + dash };
}

/** "May I know …" asks politely; "in May I want …" names the month. */
function isPoliteMay(tokens: readonly Token[], at: number): boolean {
  const word = (index: number) => {
    const token = tokens[index];
    return token?.kind === "word" ? token.word : "";
  };
  if (word(at) !== "may" || !/^(?:i|we|you|there|be)$/.test(word(at + 1))) return false;
  return !/^(?:in|of|from|to|until|till|by|before|after|this|next|and|or)$/.test(word(at - 1));
}

/** `11ல்`, `11-ஆம்`, `11th` and `குரு வை`: an ending typed apart from its word. */
function endingsAt(tokens: readonly Token[], at: number, slot: Slot, lexicon: Lexicon) {
  const none = { endings: [] as readonly Ending[], length: 0 };
  const [sense] = slot.senses;
  if (sense?.is === "mark" || sense?.is === "link") return none;
  const next = tokens[at];
  const dash = next?.kind === "mark" && next.mark === "dash" ? 1 : 0;
  const token = tokens[at + dash];
  if (token?.kind !== "word" || (dash === 1 && !token.glued)) return none;
  if (token.script === "latin") {
    const isNumber = sense?.is === "number";
    const endings = isNumber && token.glued ? LATIN_ENDINGS[token.word] : undefined;
    return endings ? { endings, length: dash + 1 } : none;
  }
  if (token.script !== "tamil" || lexicon.exact(token)) return none;
  const endings = loneEnding(soundsOf(token.word));
  return endings ? { endings, length: dash + 1 } : none;
}

function known(slot: Slot, lookUp: (word: Word) => Meaning | undefined): Slot {
  if (!isUnknown(slot) || !slot.word) return slot;
  const found = lookUp(slot.word);
  return found ? { ...slot, ...found, endings: [...found.endings, ...slot.endings] } : slot;
}

/** Finds place names of up to four words around each unknown word, the longest first. */
function withPlaces(slots: readonly Slot[], text: string, findPlaces: FindPlaces): Slot[] {
  const result = [...slots];
  for (let at = 0; at < result.length; at += 1) {
    const slot = result[at];
    if (!slot || !isUnknown(slot)) continue;
    const found = placeAround(result, at, text, findPlaces);
    if (!found) continue;
    result.splice(found.from, found.length, found.slot);
    at = found.from;
  }
  return result;
}

function placeAround(slots: readonly Slot[], at: number, text: string, findPlaces: FindPlaces) {
  for (let length = LONGEST_PLACE; length >= 1; length -= 1) {
    for (const from of length === 1 ? [at] : [at - 1, at]) {
      const window = slots.slice(from, from + length);
      if (from < 0 || from + length <= at || !isWordRun(window, length)) continue;
      if (!window.every(canBeInPlaceName)) continue;
      const slot = placeNamed(window, text, findPlaces, saysIn(slots[from - 1]));
      if (slot) return { from, length, slot };
    }
  }
  return undefined;
}

/**
 * "Kanya Kumari" and "New Delhi" have a listed word in them. No other listed word may be taken
 * for part of a name, or it would be lost from the question.
 */
function canBeInPlaceName(slot: Slot): boolean {
  const isNew = slot.tokens[0]?.word === "new";
  return isUnknown(slot) || isNew || slot.senses.some(({ is }) => is === "sign");
}

const saysIn = (slot: Slot | undefined): boolean =>
  slot?.senses.some((sense) => sense.is === "link" && sense.link === "in") ?? false;

function isWordRun(window: readonly Slot[], length: number): boolean {
  return window.length === length && window.every((slot) => slot.tokens.length === 1);
}

function placeNamed(
  window: readonly Slot[],
  text: string,
  findPlaces: FindPlaces,
  afterIn: boolean,
): Slot | undefined {
  const last = window.at(-1);
  const start = window[0]?.start ?? 0;
  const token = last?.tokens[0];
  if (!last || !token) return undefined;
  const before = window.slice(0, -1).map((slot) => slot.tokens[0]?.word ?? "");
  for (const { name, endings } of nounsOf(token)) {
    const matches = findPlaces([...before, name].join(" ")).filter(({ written }) => written);
    if (matches.length === 0) continue;
    const all = [...endings, ...last.endings];
    return span(text, start, last.end, {
      senses: [{ is: "places", matches, named: afterIn || all.length > 0 }],
      endings: all,
      tokens: [],
    });
  }
  return undefined;
}

/**
 * Few villages have a recorded Tamil name. They are found by sound, but only when nothing else
 * knows the word and the question says that a place stands here. The user is asked about it.
 */
function withPlaceBySound(
  slot: Slot,
  before: Slot | undefined,
  text: string,
  findPlaces: FindPlaces,
): Slot {
  const [token] = slot.tokens;
  if (!isUnknown(slot) || !token) return slot;
  const nouns = nounsOf(token);
  const inside = nouns.find(({ endings, name }) => endings.includes("in") && isWhole(name));
  const typed = inside ?? (saysIn(before) ? nouns[0] : undefined);
  if (!typed || typed.name.length < SHORTEST_BY_SOUND) return slot;
  const matches = findPlaces(typed.name);
  if (matches.length === 0) return slot;
  return span(text, slot.start, slot.end, {
    senses: [{ is: "places", matches, named: true }],
    endings: [...typed.endings, ...slot.endings],
    tokens: [],
  });
}

/** No Tamil name ends in ய் or வ் after a vowel sign, or in a doubled letter: மதுரைய், மீனத்த். */
const isWhole = (name: string): boolean =>
  !/[\u0bbe-\u0bcc][யவ]\u0bcd$|([\u0b95-\u0bb9])\u0bcd\1\u0bcd$/.test(name);

/** The word, and what it would be without endings: மதுரையில் gives மதுரை. */
function nounsOf(token: Pick<WordToken, "script" | "word">) {
  if (token.script === "tamil") {
    return tamilStems(soundsOf(token.word))
      .filter(({ stem }) => stem.length >= SHORTEST_PART)
      .map(({ stem, endings }) => ({ name: wordOfSounds(stem), endings }));
  }
  return latinStems(token.word).map(({ stem, endings }) => ({ name: stem, endings }));
}

/** Puts words together that were typed with a gap in them: மீ னத்தில், Jupi ter. */
function withJoinedWords(
  slots: readonly Slot[],
  text: string,
  lexicon: Lexicon,
  findPlaces: FindPlaces,
): Slot[] {
  const result = [...slots];
  for (let at = 0; at < result.length; at += 1) {
    const slot = result[at];
    if (!slot || !isUnknown(slot)) continue;
    for (const [from, length] of [
      [at, 2],
      [at - 1, 2],
      [at, 3],
      [at - 1, 3],
    ] as const) {
      const joined = from < 0 ? undefined : joinedWord(result.slice(from, from + length), length);
      if (!joined) continue;
      const found =
        lexicon.exact(joined.word) ??
        placeMeaning(joined.word, findPlaces) ??
        lexicon.bySound(joined.word);
      if (!found) continue;
      const last = joined.slots.at(-1);
      const whole = span(text, joined.slots[0]?.start ?? 0, last?.end ?? 0, {
        senses: found.senses,
        endings: [...found.endings, ...(last?.endings ?? [])],
        word: joined.word,
        tokens: [],
      });
      result.splice(from, length, whole);
      at = from;
      break;
    }
  }
  return result;
}

function joinedWord(window: readonly Slot[], length: number) {
  if (!isWordRun(window, length)) return undefined;
  const words = window.flatMap((slot) => slot.tokens);
  const script = words[0]?.script;
  if (script === undefined || words.some((token) => token.script !== script)) return undefined;
  return { slots: window, word: { script, word: words.map((token) => token.word).join("") } };
}

function placeMeaning(word: Word, findPlaces: FindPlaces): Meaning | undefined {
  for (const { name, endings } of nounsOf(word)) {
    const matches = findPlaces(name).filter(({ written }) => written);
    if (matches.length === 0) continue;
    return { senses: [{ is: "places", matches, named: endings.length > 0 }], endings };
  }
  return undefined;
}

/** Takes words apart that were typed without a gap: குருலக்னத்தில், nextyear. */
function splitWord(slot: Slot, lexicon: Lexicon): Slot[] {
  if (!isUnknown(slot) || !slot.word || slot.word.script === "other") return [slot];
  const parts = partsOf(slot.word, lexicon);
  if (!parts) return [slot];
  return parts.map((part, at) => ({
    ...slot,
    ...part,
    endings: at === parts.length - 1 ? [...part.endings, ...slot.endings] : part.endings,
  }));
}

function partsOf({ script, word }: Word, lexicon: Lexicon): readonly Meaning[] | undefined {
  const whole = script === "tamil" ? soundsOf(word) : word;
  const shortest = script === "tamil" ? SHORTEST_PART : SHORTEST_LATIN_PART;
  if (whole.length > LONGEST_JOINED) return undefined;
  const cuts: { readonly left: Meaning; readonly rest: Word }[] = [];
  for (let cut = whole.length - shortest; cut >= shortest; cut -= 1) {
    const rest = whole.slice(cut);
    // No Tamil word starts with two consonants, so the cut would be inside a word.
    if (script === "tamil" && !/^.?[aeiouAEIOUYW]/.test(rest)) continue;
    const left = lexicon.exact(wordFrom(script, whole.slice(0, cut)));
    if (left) cuts.push({ left, rest: wordFrom(script, rest) });
  }
  for (const lookUp of [lexicon.exact, lexicon.bySound]) {
    for (const { left, rest } of cuts) {
      const right = lookUp(rest);
      if (right) return [left, right];
    }
  }
  for (const { left, rest } of cuts) {
    const more = partsOf(rest, lexicon);
    if (more) return [left, ...more];
  }
  return undefined;
}

const wordFrom = (script: Script, part: string): Word => ({
  script,
  word: script === "tamil" ? wordOfSounds(part) : part,
});
