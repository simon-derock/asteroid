import { soundsOf } from "./tamil.ts";

/** What a Tamil case ending, or its English word, says about the noun it stands with. */
export type Ending =
  "in" | "to" | "from" | "until" | "within" | "object" | "of" | "with" | "and" | "or" | "ordinal";

/** A word without its endings. `stem` is in sounds for Tamil and in small letters for Latin. */
export interface Stem {
  readonly stem: string;
  readonly endings: readonly Ending[];
}

// Written and spoken forms. The same table reads an ending that stands alone, as in `11 ல்`.
const WRITTEN: Readonly<Record<string, readonly Ending[]>> = {
  "இல் இல இலே இலெ ல ல் லே லெ லோ உள்": ["in"],
  "இலும் லும் லயும் லேயும்": ["in", "and"],
  "க்கு உக்கு இற்கு ற்கு க்கான உக்கான இற்கான க்காக உக்காக இற்காக கு": ["to"],
  "இலிருந்து இலேருந்து இலேர்ந்து இலிருந்தே லிருந்து லேருந்து லேர்ந்து லருந்து லந்து இருந்து": ["from"],
  "வரை வரைக்கும் வரையில் வரையிலும்": ["until"],
  "க்குள் க்குள்ளே க்குள்ள க்குள்ளாக உக்குள் உக்குள்ளே உக்குள்ள உக்குள்ளாக இற்குள் இற்குள்ளே இற்குள்ள இற்குள்ளாக ற்குள்": [
    "within",
  ],
  "ஐ யை வை": ["object"],
  "இன் உடைய இனுடைய": ["of"],
  "ஓடு ஓட உடன் ஓடும் உடனும்": ["with"],
  "உம் ம்": ["and"],
  "ஆவது ஆம் வது ஆவதில்": ["ordinal"],
  "தான் ஏ ஆ ஆன ஆக ஆனது அன்று அன்னைக்கு அன்றைக்கு கள்": [],
};

const ENDINGS: ReadonlyMap<string, readonly Ending[]> = new Map(
  Object.entries(WRITTEN).flatMap(([forms, endings]) =>
    forms.split(" ").map((form) => [soundsOf(form), endings] as const),
  ),
);
const LONGEST_FIRST = [...ENDINGS].sort(([a], [b]) => b.length - a.length);

const LAYERS = 3;

/** The meaning of an ending that was typed apart from its word, or undefined. */
export function loneEnding(sounds: string): readonly Ending[] | undefined {
  // `1ம்` is "first", never "one and".
  if (sounds === "m" || sounds === "Am") return ["ordinal"];
  // மீன த்தில் and மதுரை யில்: the letters that join an ending stay with it.
  for (const form of [sounds, sounds.replace(/^(?:TT|y|v)/, ""), withoutLink(sounds)]) {
    const meaning = ENDINGS.get(form);
    if (meaning !== undefined && meaning.length > 0) return meaning;
  }
  return undefined;
}

/**
 * Every way to take endings off a Tamil word, the fewest first. The word itself comes first.
 * Most results are not words at all; only a word list can tell.
 */
export function tamilStems(sounds: string): readonly Stem[] {
  const seen = new Map<string, Stem>();
  let layer: Stem[] = [{ stem: sounds, endings: [] }];
  for (let depth = 0; depth <= LAYERS && layer.length > 0; depth += 1) {
    const fresh = layer.filter(({ stem }) => stem.length >= 2 && !seen.has(stem));
    for (const stem of fresh) if (!seen.has(stem.stem)) seen.set(stem.stem, stem);
    layer = fresh.flatMap(oneEndingLess);
  }
  return [...seen.values()];
}

function oneEndingLess({ stem, endings }: Stem): Stem[] {
  const shorter: Stem[] = [];
  const add = (base: string, more: readonly Ending[]) => {
    for (const form of nominatives(base))
      shorter.push({ stem: form, endings: [...more, ...endings] });
  };
  const unlinked = withoutLink(stem);
  if (unlinked !== stem) shorter.push({ stem: unlinked, endings });
  // A noun has one case. Without this, புதுக்கோட்டை would be புது with three of them.
  const hasCase = endings.some(isCase);
  for (const [ending, meaning] of LONGEST_FIRST) {
    if (hasCase && meaning.some(isCase)) continue;
    if (stem.length > ending.length + 1 && stem.endsWith(ending)) {
      add(stem.slice(0, -ending.length), meaning);
    }
  }
  if (/aTTu?$/.test(stem)) add(stem, []);
  return shorter;
}

const isCase = (ending: Ending): boolean => ending !== "and" && ending !== "ordinal";

/** What the noun looks like alone, when `base` is what is left before an ending. */
function nominatives(base: string): readonly string[] {
  const forms = [base];
  // மீனத்தில் is மீனம் + த்து + இல்.
  if (/aTTu?$/.test(base)) forms.push(base.replace(/aTTu?$/, "am"));
  // துலாத்தில் is துலாம் + த்து + இல்.
  if (/ATTu?$/.test(base)) forms.push(base.replace(/ATTu?$/, "Am"), base.replace(/TTu?$/, ""));
  // மதுரையில் has a joining ய், குருவில் a joining வ்.
  if (/[aeiouAEIOUYW][yv]$/.test(base)) forms.push(base.slice(0, -1));
  // தனுசில் drops the short உ of தனுசு, and மார்ச்சில் doubles the last letter.
  if (/[^aeiouAEIOUYW]$/.test(base)) {
    forms.push(`${base}u`);
    if (base.at(-1) === base.at(-2)) forms.push(base.slice(0, -1), `${base.slice(0, -1)}u`);
  } else if (/([^aeiouAEIOUYW])\1u$/.test(base)) {
    forms.push(base.slice(0, -2));
  }
  return forms;
}

/** Before some words Tamil adds a linking letter: குருவைக், மதுரைக், லக்னத்திற்குச். */
function withoutLink(sounds: string): string {
  return /[aeiouAEIOUYWyz][kcTp]$/.test(sounds) ? sounds.slice(0, -1) : sounds;
}

// Tamil written with Latin letters: lagnathil, maduraiyil, chennaila, guruvum.
const LATIN_ENDINGS: readonly (readonly [RegExp, string, readonly Ending[]])[] = [
  [/a(?:th|tth|thth|t|tt)(?:il|ila|ile|ula|ule|la)$/, "am", ["in"]],
  [/a(?:th|tth|thth|t|tt)(?:ukku|uku|irku|irkku)$/, "am", ["to"]],
  [/a(?:th|tth|thth|t|tt)(?:ilirundhu|ilirunthu|ulerndhu|ulendhu|ulerundhu)$/, "am", ["from"]],
  [/(?:y|v)?(?:ilirundhu|ilirunthu|lerndhu|lendhu|lirundhu|lirunthu)$/, "", ["from"]],
  [/(?:y|v)?(?:ukkulla|ukkul|kkulla|kkul)$/, "", ["within"]],
  [/(?:y|v)?(?:il|ila|ile)$/, "", ["in"]],
  [/l[ae]$/, "", ["in"]],
  [/(?:y|v)?(?:ukku|uku|kku|ku)$/, "", ["to"]],
  [/(?:y|v)?um$/, "", ["and"]],
  [/(?:y|v)?ai$/, "", ["object"]],
];

/** The same for Tamil in Latin letters. The word itself comes first. */
export function latinStems(word: string): readonly Stem[] {
  const stems: Stem[] = [{ stem: word, endings: [] }];
  for (const [ending, nominative, endings] of LATIN_ENDINGS) {
    const stem = word.replace(ending, nominative);
    if (stem !== word && stem.length >= 3) stems.push({ stem, endings });
  }
  return stems;
}

/** Romanised Tamil has no fixed spelling. Words that sound alike get the same key. */
export function latinSounds(word: string): string {
  return word
    .replace(/[^a-z]/g, "")
    .replace(/ck/g, "k")
    .replace(/zh/g, "l")
    .replace(/[sc]h/g, "s")
    .replace(/([gkbpdtj])h/g, "$1")
    .replace(/g|q|c(?=[^eiy])/g, "k")
    .replace(/b/g, "p")
    .replace(/d/g, "t")
    .replace(/w/g, "v")
    .replace(/[zj]/g, "s")
    .replace(/ee|ii|ea/g, "i")
    .replace(/oo|uu|ou/g, "u")
    .replace(/(.)\1+/g, "$1")
    .replace(/([kpt])[iu]([rn])(?=[aeiou])/g, "$1$2")
    .replace(/viy/g, "vy");
}
