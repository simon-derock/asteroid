import type { Language } from "./contract.ts";
import { ENGLISH } from "./english.ts";
import type { Phrasebook } from "./phrasebook.ts";
import { TAMIL } from "./tamil.ts";

const BOOKS: Readonly<Record<Language, Phrasebook>> = { ta: TAMIL, en: ENGLISH };

/** `phrasesIn("en").until("06:58")` is "until 06:58". */
export function phrasesIn(language: Language): Phrasebook {
  return BOOKS[language];
}
