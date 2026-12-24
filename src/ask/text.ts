import { tidyTamil } from "./tamil.ts";

// Cuts a question into words, numbers and marks. Every piece remembers where it came from, so
// whatever is not understood can be shown exactly as it was typed (ASK-004).

/** Part of the question: from `start` up to but not including `end`, in UTF-16 units. */
export interface Span {
  readonly text: string;
  readonly start: number;
  readonly end: number;
}

export type Script = "tamil" | "latin" | "other";

interface Common extends Span {
  /** Touches the piece before it, as the ending does in `11ல்`. */
  readonly glued: boolean;
}

export type Token = Common &
  (
    | { readonly kind: "word"; readonly script: Script; readonly word: string }
    | { readonly kind: "number"; readonly value: number; readonly padded: boolean }
    | {
        readonly kind: "clock";
        readonly hour: number;
        readonly minute: number;
        readonly padded: boolean;
      }
    /** `15/3/2027`. The order of day and month is still open. */
    | { readonly kind: "date"; readonly parts: readonly number[]; readonly yearFirst: boolean }
    | { readonly kind: "mark"; readonly mark: Mark }
  );

export type Mark = "comma" | "stop" | "dash" | "and" | "quiet";

const TAMIL_ZERO = 0x0be6;

// In order of trial. `y` pins each one to the place that is being read.
const YEAR_FIRST = /(\d{4})([-/.])(\d{1,2})\2(\d{1,2})(?!\d)/y;
const YEAR_LAST = /(\d{1,2})([-/.])(\d{1,2})\2(\d{4}|\d{2})(?!\d)/y;
const CLOCK = /(\d{1,2})[:.](\d{2})(?!\d)/y;
const DAY_AND_MONTH = /(\d{1,2})\/(\d{1,2})(?!\d)/y;
const NUMBER = /\d+/y;
const MERIDIEM = /[ap]\s?\.\s?m\b\.?/iy;
const TAMIL = /[\u0b80-\u0be5\u0bf0-\u0bff][\u0b80-\u0be5\u0bf0-\u0bff\u200b-\u200d\u2060]*/y;
const LATIN = /\p{Script=Latin}[\p{Script=Latin}\p{M}]*(?:['’]\p{Script=Latin}+)*/uy;
const MARK = /[-,;:.?!&+/()[\]{}"'‘’“”*…।–—\u200b-\u200d\u2060\ufeff]/y;
const OTHER = /[^\s\d\p{Script=Latin}\p{Script=Tamil}\-,;:.?!&+/()[\]{}"'‘’“”*…।–—]+/uy;

/** Reads the whole text. Only white space is left out of the result. */
export function tokensOf(text: string): readonly Token[] {
  const plain = withPlainDigits(text);
  const tokens: Token[] = [];
  let at = 0;
  let glued = false;
  while (at < plain.length) {
    if (/\s/.test(plain.charAt(at))) {
      if (plain[at] === "\n") tokens.push(marked(text, at, "stop"));
      at += 1;
      glued = false;
      continue;
    }
    const token = tokenAt(text, plain, at, glued);
    tokens.push(token);
    at = token.end;
    glued = true;
  }
  return tokens;
}

/** Tamil digits become 0 to 9. Each is one unit long both ways, so positions stay true. */
function withPlainDigits(text: string): string {
  return text.replace(/[\u0be6-\u0bef]/g, (digit) => String(digit.charCodeAt(0) - TAMIL_ZERO));
}

function marked(text: string, at: number, mark: Mark): Token {
  return { kind: "mark", mark, text: text.slice(at, at + 1), start: at, end: at + 1, glued: false };
}

function tokenAt(text: string, plain: string, at: number, glued: boolean): Token {
  const read = (pattern: RegExp): readonly string[] | undefined => {
    pattern.lastIndex = at;
    return pattern.exec(plain) ?? undefined;
  };
  const common = (found: readonly string[]): Common => {
    const end = at + (found[0] ?? "").length;
    return { text: text.slice(at, end), start: at, end, glued };
  };
  const digits = (found: readonly string[], ...groups: number[]) =>
    groups.map((group) => Number(found[group]));

  const yearFirst = read(YEAR_FIRST);
  if (yearFirst) {
    return {
      ...common(yearFirst),
      kind: "date",
      parts: digits(yearFirst, 1, 3, 4),
      yearFirst: true,
    };
  }
  const yearLast = read(YEAR_LAST);
  if (yearLast) {
    return {
      ...common(yearLast),
      kind: "date",
      parts: digits(yearLast, 1, 3, 4),
      yearFirst: false,
    };
  }
  const clock = read(CLOCK);
  if (clock) {
    const [hour = 0, minute = 0] = digits(clock, 1, 2);
    if (hour <= 24 && minute < 60) {
      const padded = plain[at] === "0";
      return { ...common(clock), kind: "clock", hour, minute, padded };
    }
  }
  const dayAndMonth = read(DAY_AND_MONTH);
  if (dayAndMonth) {
    const parts = digits(dayAndMonth, 1, 2);
    return { ...common(dayAndMonth), kind: "date", parts, yearFirst: false };
  }
  const number = read(NUMBER);
  if (number) {
    const typed = number[0] ?? "";
    const padded = typed.length > 1 && typed.startsWith("0");
    return { ...common(number), kind: "number", value: Number(typed), padded };
  }
  const meridiem = read(MERIDIEM);
  if (meridiem) {
    const word = (meridiem[0] ?? "").toLowerCase().startsWith("a") ? "am" : "pm";
    return { ...common(meridiem), kind: "word", script: "latin", word };
  }
  const tamil = read(TAMIL);
  if (tamil) {
    return { ...common(tamil), kind: "word", script: "tamil", word: tidyTamil(tamil[0] ?? "") };
  }
  const latin = read(LATIN);
  if (latin) {
    return { ...common(latin), kind: "word", script: "latin", word: tidyLatin(latin[0] ?? "") };
  }
  const mark = read(MARK);
  if (mark) return { ...common(mark), kind: "mark", mark: markOf(mark[0] ?? "") };
  const other = read(OTHER) ?? [plain.charAt(at)];
  return { ...common(other), kind: "word", script: "other", word: other[0] ?? "" };
}

function markOf(typed: string): Mark {
  if (typed === ",") return "comma";
  if (/[;.?!…।]/.test(typed)) return "stop";
  if (/[-–—]/.test(typed)) return "dash";
  return typed === "&" || typed === "+" ? "and" : "quiet";
}

/** Small letters without accents, so `Śani` and `sani` are one word. */
function tidyLatin(typed: string): string {
  return typed
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/’/g, "'")
    .replace(/'s$/, "");
}
