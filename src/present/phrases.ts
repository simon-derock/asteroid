import type { Language } from "./contract.ts";
import { ENGLISH } from "./english.ts";
import type { Phrasebook } from "./phrasebook.ts";
import { TAMIL } from "./tamil.ts";

const BOOKS: Readonly<Record<Language, Phrasebook>> = { ta: TAMIL, en: ENGLISH };

/** `phrasesIn("en").until("6:58 am")` is "until 6:58 am". */
export function phrasesIn(language: Language): Phrasebook {
  return BOOKS[language];
}
