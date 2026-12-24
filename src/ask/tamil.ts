// Tamil as people type it: letters in an odd order, case endings joined to words, and spellings
// that sound alike. Words are compared by their sounds, one letter for each sound, because a
// Tamil ending starts in the middle of a written letter: குருவை is குரு + வ் + ஐ.

const VOWELS: Readonly<Record<string, string>> = {
  அ: "a",
  ஆ: "A",
  இ: "i",
  ஈ: "I",
  உ: "u",
  ஊ: "U",
  எ: "e",
  ஏ: "E",
  ஐ: "Y",
  ஒ: "o",
  ஓ: "O",
  ஔ: "W",
};
const VOWEL_SIGNS: Readonly<Record<string, string>> = {
  "\u0bbe": "A",
  "\u0bbf": "i",
  "\u0bc0": "I",
  "\u0bc1": "u",
  "\u0bc2": "U",
  "\u0bc6": "e",
  "\u0bc7": "E",
  "\u0bc8": "Y",
  "\u0bca": "o",
  "\u0bcb": "O",
  "\u0bcc": "W",
};
const CONSONANTS: Readonly<Record<string, string>> = {
  க: "k",
  ங: "G",
  ச: "c",
  ஞ: "J",
  ட: "t",
  ண: "N",
  த: "T",
  ந: "w",
  ப: "p",
  ம: "m",
  ய: "y",
  ர: "r",
  ல: "l",
  வ: "v",
  ழ: "z",
  ள: "L",
  ற: "R",
  ன: "n",
  ஜ: "j",
  ஷ: "S",
  // ஶ and ஸ are one sound. The later one is used when sounds are written as letters again.
  ஶ: "s",
  ஸ: "s",
  ஹ: "h",
};
const PULLI = "\u0bcd";
const LETTER_OF_VOWEL = flipped(VOWELS);
const SIGN_OF_VOWEL = flipped(VOWEL_SIGNS);
const LETTER_OF_CONSONANT = flipped(CONSONANTS);

/** Letters in one order: a vowel sign follows its consonant and is written as one sign. */
export function tidyTamil(typed: string): string {
  return (
    typed
      .replace(/[\u200b-\u200d\u2060]/g, "")
      .normalize("NFC")
      // Old fonts put ெ, ே and ை before the letter they belong to.
      .replace(/(^|[^\u0b95-\u0bb9])([\u0bc6-\u0bc8])([\u0b95-\u0bb9])/g, "$1$3$2")
      .replace(/\u0bbe\u0bc6/g, "\u0bca")
      .replace(/\u0bbe\u0bc7/g, "\u0bcb")
      .normalize("NFC")
      // ௌ typed as ெ and the letter ள.
      .replace(/\u0bc6\u0bb3(?![\u0bbe-\u0bcd])/g, "\u0bcc")
      .replace(/([\u0bbe-\u0bcd])\1+/g, "$1")
  );
}

/** One letter for each sound. Expects a word from `tidyTamil`. */
export function soundsOf(word: string): string {
  let sounds = "";
  for (let at = 0; at < word.length; at += 1) {
    const letter = word.charAt(at);
    const consonant = CONSONANTS[letter];
    if (consonant === undefined) {
      sounds += VOWELS[letter] ?? (letter === "\u0b82" ? "m" : "");
      continue;
    }
    const next = word.charAt(at + 1);
    const vowel = VOWEL_SIGNS[next];
    sounds += consonant;
    if (next === PULLI) at += 1;
    else if (vowel !== undefined) {
      sounds += vowel;
      at += 1;
    } else sounds += "a";
  }
  return sounds;
}

/** The reverse of `soundsOf`. */
export function wordOfSounds(sounds: string): string {
  let word = "";
  let open = false;
  for (const sound of sounds) {
    const consonant = LETTER_OF_CONSONANT[sound];
    if (consonant !== undefined) {
      word += (open ? PULLI : "") + consonant;
      open = true;
    } else {
      if (open) word += sound === "a" ? "" : (SIGN_OF_VOWEL[sound] ?? "");
      else word += LETTER_OF_VOWEL[sound] ?? "";
      open = false;
    }
  }
  return word + (open ? PULLI : "");
}

/** Equal for spellings that people mix up: ந ன ண, ர ற, ல ள ழ, ச ஜ ஷ ஸ, long and doubled. */
export function looseSounds(sounds: string): string {
  return (
    sounds
      .replace(/[Nw]/g, "n")
      .replace(/R/g, "r")
      .replace(/[Lz]/g, "l")
      .replace(/[Ssj]/g, "c")
      .replace(/[AIUEO]/g, (long) => long.toLowerCase())
      .replace(/([^aeiouYW])\1+/g, "$1")
      // சுக்ரன் and சுக்கிரன், லக்னம் and லக்கினம்.
      .replace(/([kTtp])[iu]([rn])(?=[aeiouY])/g, "$1$2")
  );
}

function flipped(table: Readonly<Record<string, string>>): Readonly<Record<string, string>> {
  return Object.fromEntries(Object.entries(table).map(([letter, sound]) => [sound, letter]));
}
