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

/** Small letters a to z, digits and single spaces. Tamil is spelled out in Latin letters. */
export function lettersOf(text: string): string {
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
  const text = tamil.replace(/ற்ற/g, "ட்ர").replace(/ன்ற/g, "ன்ட்ர");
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

type Rules = readonly (readonly [RegExp, string])[];

// Applied in this order to words with a space between them.
const WORD_RULES: Rules = [
  [/\bgn/g, "n"], // Gnanapuram, ஞானபுரம்
  [/\bh+/g, ""], // Hosur, ஓசூர்
  [/zh/g, "l"], // Kozhikode, கோழிக்கோடு
  [/c+(?=[eihy])/g, "s"], // Chennai, Cennai
  [/x/g, "ks"],
  [/([bcdfgjklmnpqrstvwxz])h+/g, "$1"], // Thanjavur, Tanjavur
  [/h+(?=[aeiouy])/g, "k"], // Mahabalipuram, மகாபலிபுரம்
  [/h+/g, ""], // Aligarh
  [/(^|[^aeiouy])y(?=[^aeiouy ])/g, "$1ai"], // Mysore, மைசூர்
  [/w(?![aeiouy])/g, "u"], // Lucknow, லக்னோ
  [/[dt]+(?=[jsz])/g, "k"], // மீனாட்சி, Meenakshi
];
// Applied when the spaces are gone, because people write Chengal Pattu and Chengalpattu.
const SOUND_RULES: Rules = [
  [/[eiy]+/g, "i"],
  [/[ou]+/g, "u"],
  [/a+/g, "a"],
  [/[cgkq]+/g, "k"],
  [/[jsz]+/g, "s"],
  [/[dt]+/g, "t"],
  [/[bfp]+/g, "p"],
  [/[vw]+/g, "v"],
  [/n+(?=p)/g, "m"], // Senbagam, செம்பகம்
  [/([lmnr])\1+/g, "$1"],
];

/** The sound of a complete name, in one piece. Takes the result of `lettersOf`. */
export function soundOf(letters: string): string {
  return apply(SOUND_RULES, apply(WORD_RULES, letters).replaceAll(" ", ""));
}

function apply(rules: Rules, text: string): string {
  let result = text;
  for (const [pattern, replacement] of rules) result = result.replace(pattern, replacement);
  return result;
}

// A last letter that turns into another sound when the next one is typed. The first item is what
// has been typed, the second what it may become.
const UNFINISHED: Rules = [
  [/c+$/, "s"], // "c" on the way to "ch"
  [/z$/, "l"], // "z" on the way to "zh"
  [/([^aeiouy])y$/, "$1ai"], // "my" on the way to "mys"
  [/[td]+$/, "ks"], // "meenat" on the way to "meenatshi"
  [/n$/, "mp"], // "sen" on the way to "senbagam"
];

/** Every way the text so far may begin a name. The most likely reading comes first. */
export function soundsTyped(text: string): readonly string[] {
  const typed = tidyTamil(text).trimEnd();
  const last = typed.charAt(typed.length - 1);
  const starts = [lettersOf(typed)];
  const [letters = ""] = starts;
  // The last Tamil letter may still get a sign, so its built-in "a" is not certain yet.
  if (last in TAMIL_CONSONANTS) starts[0] = letters.slice(0, -1);
  // ற may become ற்ற, and a keyboard may write ொ as ெ and ா.
  if (/ற\u0bcd?$/.test(typed))
    starts.push(`${typed.endsWith("ற") ? letters.slice(0, -2) : letters.slice(0, -1)}tr`);
  if (last === "\u0bc6" || last === "\u0bc7") starts.push(`${letters.slice(0, -1)}o`);

  // கவுண்டம்பாளையம் is written Kavundampalayam, Goundampalayam and Gowndampalayam.
  for (const start of [...starts]) {
    starts.push(start.replace(/(ou|ow|au)(?=[^aeiouy ])/g, "avu"));
    starts.push(start.replace(/avu(?=[^aeiouy ])/g, "ou"));
  }
  const sounds = new Set<string>();
  // A last "w" may be a vowel or a consonant, so it says nothing yet.
  for (const start of starts) sounds.add(soundOf(start.replace(/wh?$/, "")));
  for (const start of starts) {
    for (const [end, other] of UNFINISHED) {
      if (end.test(start)) sounds.add(soundOf(start.replace(end, other)));
    }
  }
  // "H" is silent at the start of a name, so its sound is empty. Without letters there is none.
  if (letters === "" || starts[0] === "") sounds.delete("");
  return [...sounds];
}

/** Two sounds that differ only in the vowels at the end are one name: Sivaganga, சிவகங்கை. */
export function withoutEnding(sound: string): string {
  const rest = sound.replace(/[aiu]+$/, "");
  return rest.length < 3 ? sound : rest;
}
