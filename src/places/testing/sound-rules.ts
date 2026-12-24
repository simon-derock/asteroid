// The rules of `soundOf`, one by one. Slow and easy to check, so tests compare the two.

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

export function soundByRules(letters: string): string {
  return apply(SOUND_RULES, apply(WORD_RULES, letters).replaceAll(" ", ""));
}

function apply(rules: Rules, text: string): string {
  let result = text;
  for (const [pattern, replacement] of rules) result = result.replace(pattern, replacement);
  return result;
}
