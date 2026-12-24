import type { Language } from "../../present/contract.ts";
import { en } from "./en.ts";
import { ta } from "./ta.ts";
import type { Words } from "./words.ts";

export type { PurposeName, ThemeChoice, Words } from "./words.ts";

const ALL: Readonly<Record<Language, Words>> = { en, ta };

export function wordsIn(language: Language): Words {
  return ALL[language];
}
