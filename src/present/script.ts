import type { Language } from "./contract.ts";

const OWN_SCRIPT: Readonly<Record<Language, RegExp>> = {
  ta: /^\p{Script=Tamil}/u,
  en: /^\p{Script=Latin}/u,
};

/** Chart numbers such as D9 are the same in both languages. */
const SHARED = /(?<![\p{L}\p{N}])D\d{1,2}(?![\p{L}\p{N}])/gu;

/** The words of a text that are not in the script of its language (L10N-001). */
export function strayWords(text: string, language: Language): readonly string[] {
  const words = text.replace(SHARED, " ").match(/\p{L}[\p{L}\p{M}]*/gu) ?? [];
  return words.filter((word) => !OWN_SCRIPT[language].test(word));
}
