import type { Language } from "./contract.ts";
import { strayWords } from "./script.ts";
import {
  ALLOWED_TEXTS,
  type AllowedText,
  ENGLISH_WORDS,
  TAMIL_WORDS,
  type WordGroup,
} from "./word-list.ts";

export interface TextProblem {
  /** `script` is a word in the script of the other language (L10N-001). */
  readonly kind: WordGroup | "script";
  /** The word as it stands in the text. */
  readonly found: string;
}

interface ListedWord {
  readonly group: WordGroup;
  readonly pattern: RegExp;
  /** Words that hold the listed letters and mean something else. */
  readonly lookalikes: readonly string[];
}

const LETTER = "[\\p{L}\\p{M}]";
const LISTS: Readonly<Record<Language, readonly ListedWord[]>> = {
  ta: read(TAMIL_WORDS, (entry) => {
    const start = entry.startsWith("*") ? `${LETTER}*` : `(?<!${LETTER}|\\p{N})`;
    return `${start}${literal(entry.replace("*", ""), "[\\s-]*")}${LETTER}*`;
  }),
  en: read(ENGLISH_WORDS, (entry) => {
    const end = entry.endsWith("*") ? `${LETTER}*` : `(?!${LETTER})`;
    return `(?<!${LETTER}|\\p{N})${literal(entry.replace("*", ""), "[\\s-]+")}${end}`;
  }),
};

/**
 * Everything in a text that users should not read: listed words (POS-007, POS-008) and words of
 * the other language (L10N-001). `allowed` holds the places where a listed word is right.
 */
export function textProblems(
  text: string,
  language: Language,
  allowed: readonly AllowedText[] = ALLOWED_TEXTS,
): readonly TextProblem[] {
  const checked = withoutAllowed(readable(text), language, allowed);
  const listed = LISTS[language].flatMap(({ group, pattern, lookalikes }) =>
    [...checked.matchAll(pattern)]
      .filter(([found]) => !lookalikes.some((word) => found.includes(word)))
      .map(([found]): TextProblem => ({ kind: group, found })),
  );
  const stray = strayWords(checked, language).map(
    (found): TextProblem => ({ kind: "script", found }),
  );
  return [...listed, ...stray];
}

/** One spelling for letters that look the same, and no invisible signs between them. */
function readable(text: string): string {
  return text.normalize("NFC").replace(/[\u00AD\u200B-\u200D\u2060\uFEFF]/g, "");
}

function withoutAllowed(text: string, language: Language, allowed: readonly AllowedText[]): string {
  let rest = text;
  for (const entry of allowed) {
    if (entry.language !== language) continue;
    if (entry.whole) {
      if (text.trim() === entry.text) return "";
    } else rest = rest.replaceAll(entry.text, " ");
  }
  return rest;
}

function read(
  words: Readonly<Record<WordGroup, string>>,
  patternOf: (entry: string) => string,
): readonly ListedWord[] {
  return (Object.keys(words) as WordGroup[]).flatMap((group) =>
    words[group].split(",").map((item) => {
      const [entry = "", ...lookalikes] = item.split("≠").map((word) => word.trim());
      return { group, pattern: new RegExp(patternOf(entry), "giu"), lookalikes };
    }),
  );
}

function literal(entry: string, space: string): string {
  return entry
    .split(/\s+/)
    .map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join(space);
}
