// Turns a name into its rough sound, so that one place is found in both scripts and in every
// common spelling: மதுரை, Madurai and Mathurai all become "maturai".
//
// Tamil script does not tell k from g, t from d or p from b, and English spelling does not tell
// long vowels from short ones or ல from ள and ழ. The sound keeps only what both can say:
// the vowels a, i and u, and the consonants k, s, t, p, m, n, r, l and v.

const VOWEL_SIGNS: Readonly<Record<string, string>> = {
  "\u0bbe": "a",
  "\u0bbf": "i",
  "\u0bc0": "i",
  "\u0bc1": "u",
  "\u0bc2": "u",
  "\u0bc6": "e",
  "\u0bc7": "e",
  "\u0bc8": "ai",
  "\u0bca": "o",
  "\u0bcb": "o",
  "\u0bcc": "au",
  "\u0bcd": "",
};
const TAMIL_VOWELS: Readonly<Record<string, string>> = {
  அ: "a",
  ஆ: "a",
  இ: "i",
  ஈ: "i",
  உ: "u",
  ஊ: "u",
  எ: "e",
  ஏ: "e",
  ஐ: "ai",
  ஒ: "o",
  ஓ: "o",
  ஔ: "au",
};
const TAMIL_CONSONANTS: Readonly<Record<string, string>> = {
  க: "k",
  ங: "n",
  ச: "s",
  ஞ: "n",
  ட: "t",
  ண: "n",
  த: "t",
  ந: "n",
  ப: "p",
  ம: "m",
  ய: "y",
  ர: "r",
  ல: "l",
  வ: "v",
  ழ: "l",
  ள: "l",
  ற: "r",
  ன: "n",
  ஜ: "j",
  ஶ: "s",
  ஷ: "s",
  ஸ: "s",
  ஹ: "h",
};
// Latin letters that Unicode does not take apart. tools/places/build_places.py allows only these.
const LATIN_EXTRA: Readonly<Record<string, string>> = {
  ı: "i",
  ł: "l",
  đ: "d",
  ð: "d",
  ø: "o",
  ß: "ss",
  æ: "ae",
  œ: "oe",
  ə: "a",
  ħ: "h",
};

const TAMIL = /[\u0b80-\u0bff]/;

export function hasTamil(text: string): boolean {
  return TAMIL.test(text);
}

/** Tamil letters in one agreed order, however the keyboard produced them. */
export function tidyTamil(text: string): string {
  return (
    text
      .replace(/[\u200b-\u200d\u2060\ufeff]/g, "")
      .replace(/([\u0bbe-\u0bcd])\1+/g, "$1")
      .normalize("NFC")
      // The halves of ொ and ோ in the wrong order, unless the second one belongs to what follows.
      .replace(/\u0bbe([\u0bc6\u0bc7])(?![\u0b95-\u0bb9](?![\u0bbf-\u0bcd]))/g, "$1\u0bbe")
      // Some keyboards put ெ, ே and ை before the letter they belong to.
      .replace(/(^|[^\u0b95-\u0bb9])([\u0bc6-\u0bc8])([\u0b95-\u0bb9])/g, "$1$3$2")
      .normalize("NFC")
  );
}

/** Tamil words do not begin with ர or ல, so இ is put before them, but many people leave it out. */
export function withoutHelper(tamil: string): string {
  return tamil.replace(/^இ(?=[ரல])/, "");
}

/** Small letters a to z, digits and single spaces. Tamil is spelled out in Latin letters. */
export function lettersOf(text: string): string {
  // Most names are plain, and then nothing else is needed.
  const small = text.toLowerCase();
  if (/^[a-z]+(?: [a-z]+)*$/.test(small)) return small;
  const latin = hasTamil(text) ? spelledOut(tidyTamil(text)) : text;
  return latin
    .normalize("NFD")
    .toLowerCase()
    .replace(/[ıłđðøßæœəħ]/g, (letter) => LATIN_EXTRA[letter] ?? "")
    .replace(/[\u0300-\u036f'`\u2018\u2019\u02bb\u02bc]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function spelledOut(tamil: string): string {
  // ற்ற and ன்ற are spoken, and written in English, as "tr" and "ndr".
  // கிருஷ்ண is written Krishna.
  const text = tamil.replace(/ற்ற/g, "ட்ர").replace(/ன்ற/g, "ன்ட்ர").replace(/கிருஷ்/g, "க்ரிஷ்");
  let latin = "";
  for (let i = 0; i < text.length; i++) {
    const letter = text.charAt(i);
    const consonant = TAMIL_CONSONANTS[letter];
    if (consonant !== undefined) {
      latin += consonant + (text.charAt(i + 1) in VOWEL_SIGNS ? "" : "a");
    } else {
      const other = TAMIL.test(letter) ? "" : letter;
      latin += TAMIL_VOWELS[letter] ?? VOWEL_SIGNS[letter] ?? other;
    }
  }
  return latin;
}

const VOWELS = "aeiouy";
const OF_THE_TONGUE = "dt";

/**
 * The sound of a complete name, in one piece. Takes the result of `lettersOf`.
 *
 * Hot: runs for more than 100,000 names when the app starts. src/places/testing/sound-rules.ts
 * states the same rules one by one, and tests compare the two.
 */
export function soundOf(letters: string): string {
  let sound = "";
  let last = "";
  for (let i = 0; i < letters.length; i++) {
    const next = heard(letters, i);
    for (const letter of next) {
      if (letter === last && !(letter >= "0" && letter <= "9")) continue;
      if (letter === "p" && last === "n") {
        // Senbagam, செம்பகம்
        sound = sound.slice(0, -1);
        if (!sound.endsWith("m")) sound += "m";
      }
      sound += letter;
      last = letter;
    }
  }
  return sound;
}

/** What one letter adds to the sound. */
function heard(letters: string, i: number): string {
  const letter = letters.charAt(i);
  const next = letters.charAt(i + 1);
  switch (letter) {
    case " ":
      return "";
    case "a":
      return "a";
    case "e":
    case "i":
      return "i";
    case "o":
    case "u":
      return "u";
    case "y":
      // Mysore, மைசூர்
      return !isVowel(letters.charAt(i - 1)) && isConsonant(letters, i + 1) ? "ai" : "i";
    case "b":
    case "f":
    case "p":
      return "p";
    case "d":
    case "t":
      // மீனாட்சி, Meenakshi
      return beforeHiss(letters, i) ? "k" : "t";
    case "j":
    case "s":
      return "s";
    case "g":
      // Gnanapuram, ஞானபுரம்
      return next === "n" && startsWord(letters, i) ? "" : "k";
    case "k":
    case "q":
      return "k";
    case "x":
      return "ks";
    case "z":
      // Kozhikode, கோழிக்கோடு
      return next === "h" ? "l" : "s";
    case "c":
      return isSoft(letters, i) ? "s" : "k";
    case "h":
      return isSpokenH(letters, i) ? "k" : "";
    case "w": {
      // Lucknow, லக்னோ
      return isVowel(letters.charAt(pastH(letters, i + 1))) ? "v" : "u";
    }
    default:
      return letter;
  }
}

function isVowel(letter: string): boolean {
  return letter !== "" && VOWELS.includes(letter);
}

function startsWord(letters: string, i: number): boolean {
  return i === 0 || letters.charAt(i - 1) === " ";
}

function pastH(letters: string, from: number): number {
  let i = from;
  while (letters.charAt(i) === "h") i++;
  return i;
}

/** Whether a consonant or a digit is heard at `from`. */
function isConsonant(letters: string, from: number): boolean {
  const i = pastH(letters, from);
  const letter = letters.charAt(i);
  if (isVowel(letter)) return i > from;
  return letter !== "" && letter !== " ";
}

/** Chennai, Cennai: c before e, i, h or y. */
function isSoft(letters: string, from: number): boolean {
  let i = from;
  while (letters.charAt(i) === "c") i++;
  const next = letters.charAt(i);
  return next !== "" && "eihy".includes(next);
}

/** Whether d or t runs into an s. */
function beforeHiss(letters: string, from: number): boolean {
  let i = from;
  while (OF_THE_TONGUE.includes(letters.charAt(i)) || letters.charAt(i) === "h") {
    i++;
    if (i === letters.length) return false;
  }
  const next = letters.charAt(i);
  if (next === "z") return letters.charAt(i + 1) !== "h";
  return next === "s" || next === "j" || (next === "c" && isSoft(letters, i));
}

/**
 * h is silent at the start of a word (Hosur, ஓசூர்), after a consonant (Thanjavur) and before one
 * (Lahti). Between vowels it is heard as in Mahabalipuram, மகாபலிபுரம்.
 */
function isSpokenH(letters: string, i: number): boolean {
  let before = i - 1;
  while (letters.charAt(before) === "h") before--;
  const previous = letters.charAt(before);
  const afterVowel = isVowel(previous) || (previous >= "0" && previous <= "9");
  return afterVowel && isVowel(letters.charAt(pastH(letters, i)));
}

// A last letter that turns into another sound when the next one is typed. The first item is what
// has been typed, the second what it may become.
const UNFINISHED: readonly (readonly [RegExp, string])[] = [
  [/c+$/, "s"], // "c" on the way to "ch"
  [/z$/, "l"], // "z" on the way to "zh"
  [/([^aeiouy])y$/, "$1ai"], // "my" on the way to "mys"
  [/[td]+$/, "ks"], // "meenat" on the way to "meenatshi"
  [/n$/, "mp"], // "sen" on the way to "senbagam"
  [/ki(?:r(?:us?)?)?$/, "kri"], // கி on the way to கிருஷ்ணகிரி
];

/** Every way the text so far may begin a name. The most likely reading comes first. */
export function soundsTyped(text: string): readonly string[] {
  const typed = tidyTamil(text).trimEnd();
  const letters = lettersOf(typed);
  // "w" alone may be the consonant of Wellington or the vowel of Wrocław.
  if (/^wh?$/.test(letters)) return ["v", "u"];

  const starts = [typed, withoutHelper(typed)].flatMap(lettersTyped).flatMap(otherSpellings);
  const sounds = new Set<string>();
  // A last "w" may be a vowel or a consonant, so it says nothing yet.
  for (const start of starts) sounds.add(soundOf(start.replace(/wh?$/, "")));
  for (const start of starts) {
    for (const [end, other] of UNFINISHED) {
      if (end.test(start)) sounds.add(soundOf(start.replace(end, other)));
    }
  }
  // "H" is silent at the start of a name, so its sound is empty. No other text may have none.
  if (!/^(?:h|ha)$/.test(letters)) sounds.delete("");
  return [...sounds];
}

/** The letters so far. The last Tamil letter may still get a sign, or another one. */
function lettersTyped(typed: string): readonly string[] {
  const letters = lettersOf(typed);
  const last = typed.charAt(typed.length - 1);
  const certain = last in TAMIL_CONSONANTS ? letters.slice(0, -1) : letters;
  // ற on the way to ற்ற, and ெ on the way to ொ.
  if (/ற\u0bcd?$/.test(typed)) return [certain, `${certain.slice(0, -1)}tr`];
  if (/[\u0bc6\u0bc7]$/.test(typed)) return [certain, `${certain.slice(0, -1)}o`];
  return [certain];
}

/** கவுண்டம்பாளையம் is written Kavundampalayam, Goundampalayam and Gowndampalayam. */
function otherSpellings(letters: string): readonly string[] {
  return [
    letters,
    letters.replace(/(ou|ow|au)(?=[^aeiouy ])/g, "avu"),
    letters.replace(/avu(?=[^aeiouy ])/g, "ou"),
  ];
}

/** Two sounds that differ only in the vowels at the end are one name: Sivaganga, சிவகங்கை. */
export function withoutEnding(sound: string): string {
  const rest = sound.replace(/[aiu]+$/, "");
  return rest.length < 3 ? sound : rest;
}
