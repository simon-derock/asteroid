// The one approved Tamil and English form of every astrological term (L10N-003).
// `docs/glossary.md` is generated from this file. Tamil forms are those of Tamil Nadu almanacs;
// English forms spell the Tamil word where SPEC.md does, and the Sanskrit one for yogas and karanas.
import type { KaranaName } from "../panchangam/index.ts";
import { type Bilingual, type Exactly, mapped, nth } from "./bilingual.ts";
import type { BodyId, Language, SignNumber, ViewChart } from "./contract.ts";

/** Anything that is placed in a chart. */
export type PieceId = BodyId | "lagnam";

export interface ShortTerm extends Bilingual {
  /** For a small square on the board. */
  readonly short: Bilingual;
}

export const PIECES: Readonly<Record<PieceId, ShortTerm>> = {
  sun: { ta: "சூரியன்", en: "Sun", short: { ta: "சூரி", en: "Su" } },
  moon: { ta: "சந்திரன்", en: "Moon", short: { ta: "சந்", en: "Mo" } },
  mars: { ta: "செவ்வாய்", en: "Mars", short: { ta: "செவ்", en: "Ma" } },
  mercury: { ta: "புதன்", en: "Mercury", short: { ta: "புத", en: "Me" } },
  jupiter: { ta: "குரு", en: "Jupiter", short: { ta: "குரு", en: "Ju" } },
  venus: { ta: "சுக்கிரன்", en: "Venus", short: { ta: "சுக்", en: "Ve" } },
  saturn: { ta: "சனி", en: "Saturn", short: { ta: "சனி", en: "Sa" } },
  rahu: { ta: "ராகு", en: "Rahu", short: { ta: "ராகு", en: "Ra" } },
  ketu: { ta: "கேது", en: "Ketu", short: { ta: "கேது", en: "Ke" } },
  lagnam: { ta: "லக்னம்", en: "Lagnam", short: { ta: "லக்", en: "La" } },
};

export const SIGNS: Readonly<Record<SignNumber, ShortTerm>> = {
  1: { ta: "மேஷம்", en: "Mesham", short: { ta: "மேஷ", en: "Mes" } },
  2: { ta: "ரிஷபம்", en: "Rishabam", short: { ta: "ரிஷ", en: "Ris" } },
  3: { ta: "மிதுனம்", en: "Mithunam", short: { ta: "மிது", en: "Mit" } },
  4: { ta: "கடகம்", en: "Kadagam", short: { ta: "கட", en: "Kad" } },
  5: { ta: "சிம்மம்", en: "Simmam", short: { ta: "சிம்", en: "Sim" } },
  6: { ta: "கன்னி", en: "Kanni", short: { ta: "கன்", en: "Kan" } },
  7: { ta: "துலாம்", en: "Thulam", short: { ta: "துலா", en: "Thu" } },
  8: { ta: "விருச்சிகம்", en: "Viruchigam", short: { ta: "விரு", en: "Vir" } },
  9: { ta: "தனுசு", en: "Dhanusu", short: { ta: "தனு", en: "Dha" } },
  10: { ta: "மகரம்", en: "Magaram", short: { ta: "மக", en: "Mag" } },
  11: { ta: "கும்பம்", en: "Kumbam", short: { ta: "கும்", en: "Kum" } },
  12: { ta: "மீனம்", en: "Meenam", short: { ta: "மீன", en: "Mee" } },
};

/** Number 1 is Ashwini. */
export const NAKSHATRAS: Exactly<27, Bilingual> = [
  { ta: "அஸ்வினி", en: "Ashwini" },
  { ta: "பரணி", en: "Bharani" },
  { ta: "கார்த்திகை", en: "Karthigai" },
  { ta: "ரோகிணி", en: "Rohini" },
  { ta: "மிருகசீரிடம்", en: "Mirugaseeridam" },
  { ta: "திருவாதிரை", en: "Thiruvathirai" },
  { ta: "புனர்பூசம்", en: "Punarpoosam" },
  { ta: "பூசம்", en: "Poosam" },
  { ta: "ஆயில்யம்", en: "Ayilyam" },
  { ta: "மகம்", en: "Magam" },
  { ta: "பூரம்", en: "Pooram" },
  { ta: "உத்திரம்", en: "Uthiram" },
  { ta: "அஸ்தம்", en: "Hastham" },
  { ta: "சித்திரை", en: "Chithirai" },
  { ta: "சுவாதி", en: "Swathi" },
  { ta: "விசாகம்", en: "Visakam" },
  { ta: "அனுஷம்", en: "Anusham" },
  { ta: "கேட்டை", en: "Kettai" },
  { ta: "மூலம்", en: "Moolam" },
  { ta: "பூராடம்", en: "Pooradam" },
  { ta: "உத்திராடம்", en: "Uthiradam" },
  { ta: "திருவோணம்", en: "Thiruvonam" },
  { ta: "அவிட்டம்", en: "Avittam" },
  { ta: "சதயம்", en: "Sathayam" },
  { ta: "பூரட்டாதி", en: "Poorattathi" },
  { ta: "உத்திரட்டாதி", en: "Uthirattathi" },
  { ta: "ரேவதி", en: "Revathi" },
];

export const PAKSHAS = {
  waxing: { ta: "வளர்பிறை", en: "Valarpirai" },
  waning: { ta: "தேய்பிறை", en: "Theipirai" },
} as const satisfies Record<string, Bilingual>;

/** The 14 names that both halves of the Moon's month share. */
export const PAKSHA_TITHIS: Exactly<14, Bilingual> = [
  { ta: "பிரதமை", en: "Prathamai" },
  { ta: "துவிதியை", en: "Dvithiyai" },
  { ta: "திருதியை", en: "Thrithiyai" },
  { ta: "சதுர்த்தி", en: "Chathurthi" },
  { ta: "பஞ்சமி", en: "Panchami" },
  { ta: "சஷ்டி", en: "Sashti" },
  { ta: "சப்தமி", en: "Sapthami" },
  { ta: "அஷ்டமி", en: "Ashtami" },
  { ta: "நவமி", en: "Navami" },
  { ta: "தசமி", en: "Dasami" },
  { ta: "ஏகாதசி", en: "Ekadasi" },
  { ta: "துவாதசி", en: "Dvadasi" },
  { ta: "திரயோதசி", en: "Thrayodasi" },
  { ta: "சதுர்த்தசி", en: "Chathurdasi" },
];

/** Number 1 follows the new moon, 15 is Pournami and 30 is Amavasai (PAN-002). */
export const TITHIS: readonly Bilingual[] = [
  ...PAKSHA_TITHIS.map((name) => together(PAKSHAS.waxing, name)),
  { ta: "பௌர்ணமி", en: "Pournami" },
  ...PAKSHA_TITHIS.map((name) => together(PAKSHAS.waning, name)),
  { ta: "அமாவாசை", en: "Amavasai" },
];

export const YOGAS: Exactly<27, Bilingual> = [
  { ta: "விஷ்கம்பம்", en: "Vishkambha" },
  { ta: "பிரீதி", en: "Priti" },
  { ta: "ஆயுஷ்மான்", en: "Ayushman" },
  { ta: "சௌபாக்கியம்", en: "Saubhagya" },
  { ta: "சோபனம்", en: "Shobhana" },
  { ta: "அதிகண்டம்", en: "Atiganda" },
  { ta: "சுகர்மம்", en: "Sukarma" },
  { ta: "திருதி", en: "Dhriti" },
  { ta: "சூலம்", en: "Shula" },
  { ta: "கண்டம்", en: "Ganda" },
  { ta: "விருத்தி", en: "Vriddhi" },
  { ta: "துருவம்", en: "Dhruva" },
  { ta: "வியாகாதம்", en: "Vyaghata" },
  { ta: "ஹர்ஷணம்", en: "Harshana" },
  { ta: "வஜ்ரம்", en: "Vajra" },
  { ta: "சித்தி", en: "Siddhi" },
  { ta: "வியதீபாதம்", en: "Vyatipata" },
  { ta: "வரியான்", en: "Variyan" },
  { ta: "பரிகம்", en: "Parigha" },
  { ta: "சிவம்", en: "Shiva" },
  { ta: "சித்தம்", en: "Siddha" },
  { ta: "சாத்தியம்", en: "Sadhya" },
  { ta: "சுபம்", en: "Shubha" },
  { ta: "சுப்பிரம்", en: "Shukla" },
  { ta: "பிராமியம்", en: "Brahma" },
  { ta: "ஐந்திரம்", en: "Indra" },
  { ta: "வைதிருதி", en: "Vaidhriti" },
];

/** `karanaTerm` in `limb-terms.ts` finds the name of a half-tithi from 1 to 60 (PAN-005). */
export const KARANAS = {
  bava: { ta: "பவம்", en: "Bava" },
  balava: { ta: "பாலவம்", en: "Balava" },
  kaulava: { ta: "கௌலவம்", en: "Kaulava" },
  taitila: { ta: "தைதுலம்", en: "Taitila" },
  garaja: { ta: "கரசை", en: "Garaja" },
  vanija: { ta: "வணிசை", en: "Vanija" },
  vishti: { ta: "பத்திரை", en: "Vishti" },
  shakuni: { ta: "சகுனி", en: "Shakuni" },
  chatushpada: { ta: "சதுஷ்பாதம்", en: "Chatushpada" },
  naga: { ta: "நாகவம்", en: "Naga" },
  kimstughna: { ta: "கிம்ஸ்துக்னம்", en: "Kimstughna" },
} as const satisfies Record<KaranaName, Bilingual>;

/** Number 1 is Sunday, as in `Vaaram` of `src/panchangam`. */
export const WEEKDAYS: Exactly<7, Bilingual> = [
  { ta: "ஞாயிற்றுக்கிழமை", en: "Sunday" },
  { ta: "திங்கட்கிழமை", en: "Monday" },
  { ta: "செவ்வாய்க்கிழமை", en: "Tuesday" },
  { ta: "புதன்கிழமை", en: "Wednesday" },
  { ta: "வியாழக்கிழமை", en: "Thursday" },
  { ta: "வெள்ளிக்கிழமை", en: "Friday" },
  { ta: "சனிக்கிழமை", en: "Saturday" },
];

/** Number 1 is Chithirai. */
export const TAMIL_MONTHS: Exactly<12, Bilingual> = [
  { ta: "சித்திரை", en: "Chithirai" },
  { ta: "வைகாசி", en: "Vaikasi" },
  { ta: "ஆனி", en: "Aani" },
  { ta: "ஆடி", en: "Aadi" },
  { ta: "ஆவணி", en: "Aavani" },
  { ta: "புரட்டாசி", en: "Purattasi" },
  { ta: "ஐப்பசி", en: "Aippasi" },
  { ta: "கார்த்திகை", en: "Karthigai" },
  { ta: "மார்கழி", en: "Margazhi" },
  { ta: "தை", en: "Thai" },
  { ta: "மாசி", en: "Maasi" },
  { ta: "பங்குனி", en: "Panguni" },
];

export const CALENDAR_MONTHS: Exactly<12, Bilingual> = [
  { ta: "ஜனவரி", en: "January" },
  { ta: "பிப்ரவரி", en: "February" },
  { ta: "மார்ச்", en: "March" },
  { ta: "ஏப்ரல்", en: "April" },
  { ta: "மே", en: "May" },
  { ta: "ஜூன்", en: "June" },
  { ta: "ஜூலை", en: "July" },
  { ta: "ஆகஸ்ட்", en: "August" },
  { ta: "செப்டம்பர்", en: "September" },
  { ta: "அக்டோபர்", en: "October" },
  { ta: "நவம்பர்", en: "November" },
  { ta: "டிசம்பர்", en: "December" },
];

export const CHART_NAMES: Readonly<Record<ViewChart, Bilingual>> = {
  D1: { ta: "ராசி", en: "Rasi" },
  D2: { ta: "ஓரை", en: "Hora" },
  D3: { ta: "திரேக்காணம்", en: "Drekkana" },
  D4: { ta: "சதுர்த்தாம்சம்", en: "Chaturthamsa" },
  D7: { ta: "சப்தாம்சம்", en: "Saptamsa" },
  D9: { ta: "நவாம்சம்", en: "Navamsa" },
  D10: { ta: "தசாம்சம்", en: "Dasamsa" },
  D12: { ta: "துவாதசாம்சம்", en: "Dwadasamsa" },
  D16: { ta: "சோடசாம்சம்", en: "Shodasamsa" },
  D20: { ta: "விம்சாம்சம்", en: "Vimsamsa" },
  D24: { ta: "சதுர்விம்சாம்சம்", en: "Chaturvimsamsa" },
  D27: { ta: "சப்தவிம்சாம்சம்", en: "Saptavimsamsa" },
  D30: { ta: "திரிம்சாம்சம்", en: "Trimsamsa" },
  D40: { ta: "கவேதாம்சம்", en: "Khavedamsa" },
  D45: { ta: "அட்சவேதாம்சம்", en: "Akshavedamsa" },
  D60: { ta: "சஷ்டியாம்சம்", en: "Shashtiamsa" },
};

/** From the longest period to the shortest (CHART-005). */
export const DASA_LEVELS: Exactly<4, Bilingual> = [
  { ta: "தசை", en: "Dasa" },
  { ta: "புக்தி", en: "Bukthi" },
  { ta: "அந்தரம்", en: "Antharam" },
  { ta: "சூட்சுமம்", en: "Sookshmam" },
];

/** Texts that rules cite (`docs/sources.md`), by the key a rule gives in `source.text`. */
export const SOURCE_TITLES: Readonly<Record<string, Bilingual>> = {
  "Brihat Jataka": { ta: "பிருகத் ஜாதகம்", en: "Brihat Jataka" },
  "Brihat Parashara Hora Shastra": {
    ta: "பிருகத் பராசர ஹோரா சாஸ்திரம்",
    en: "Brihat Parashara Hora Shastra",
  },
  "Brihat Samhita": { ta: "பிருகத் சம்கிதை", en: "Brihat Samhita" },
  "Jataka Chandrika": { ta: "ஜாதக சந்திரிகை", en: "Jataka Chandrika" },
  "Jataka Parijata": { ta: "ஜாதக பாரிஜாதம்", en: "Jataka Parijata" },
  Kalaprakasika: { ta: "காலப்பிரகாசிகை", en: "Kalaprakasika" },
  "Muhurta Chintamani": { ta: "முகூர்த்த சிந்தாமணி", en: "Muhurta Chintamani" },
  "Pachai Segaram": { ta: "பச்சைய சேகரம்", en: "Pachai Segaram" },
  Sadhagalankaram: { ta: "சாதகாலங்காரம்", en: "Sadhagalankaram" },
  Sundarasekaram: { ta: "சுந்தரசேகரம்", en: "Sundarasekaram" },
};

/** Words for the parts of the panchangam and the chart themselves. */
export const CONCEPTS = {
  panchangam: { ta: "பஞ்சாங்கம்", en: "Panchangam" },
  thirukkanitham: { ta: "திருக்கணிதம்", en: "Thirukkanitham" },
  vaaram: { ta: "வாரம்", en: "Vaaram" },
  tithi: { ta: "திதி", en: "Tithi" },
  nakshatra: { ta: "நட்சத்திரம்", en: "Nakshatra" },
  pada: { ta: "பாதம்", en: "Pada" },
  yoga: { ta: "யோகம்", en: "Yoga" },
  karana: { ta: "கரணம்", en: "Karana" },
  sunrise: { ta: "சூரிய உதயம்", en: "Sunrise" },
  sunset: { ta: "சூரிய அஸ்தமனம்", en: "Sunset" },
  tamilDay: { ta: "தமிழ் நாள்", en: "Tamil day" },
  tamilDate: { ta: "தமிழ்த் தேதி", en: "Tamil date" },
  ayanamsa: { ta: "அயனாம்சம்", en: "Ayanamsa" },
  chart: { ta: "ஜாதகம்", en: "Chart" },
  planet: { ta: "கிரகம்", en: "Planet" },
  sign: { ta: "ராசி", en: "Sign" },
  degree: { ta: "பாகை", en: "Degree" },
  house: { ta: "வீடு", en: "House" },
  aspect: { ta: "பார்வை", en: "Aspect" },
  conjunction: { ta: "சேர்க்கை", en: "Together" },
  exalted: { ta: "உச்சம்", en: "Exalted" },
  ownSign: { ta: "ஆட்சி", en: "Own sign" },
  vargottama: { ta: "வர்கோத்தமம்", en: "Vargottama" },
  houseLord: { ta: "அதிபதி", en: "House lord" },
} as const satisfies Record<string, Bilingual>;

export const signTerm = (sign: number): Bilingual => nth(Object.values(SIGNS), sign, "sign");
export const nakshatraTerm = (number: number): Bilingual => nth(NAKSHATRAS, number, "nakshatra");
export const tithiTerm = (number: number): Bilingual => nth(TITHIS, number, "tithi");
export const yogaTerm = (number: number): Bilingual => nth(YOGAS, number, "yoga");
export const weekdayTerm = (number: number): Bilingual => nth(WEEKDAYS, number, "weekday");
export const tamilMonthTerm = (number: number): Bilingual =>
  nth(TAMIL_MONTHS, number, "Tamil month");

/** Rules, by English name, that two source texts define the other way round (RULE-006). */
export const NAMES_TEXTS_DISAGREE_ON: readonly string[] = ["Vesi Yoga", "Vasi Yoga"];

export function sourceTitle(text: string): Bilingual {
  const title = Object.hasOwn(SOURCE_TITLES, text) ? SOURCE_TITLES[text] : undefined;
  if (title === undefined) throw new RangeError(`the glossary has no title for: ${text}`);
  return title;
}

/** What Tamil says before a 12-hour time, where English writes 24 hours. `hour` is 0 to 23. */
export function tamilPartOfDay(hour: number): string {
  if (hour < 3) return "நள்ளிரவு";
  if (hour < 6) return "அதிகாலை";
  if (hour < 12) return "காலை";
  if (hour < 16) return "பகல்";
  if (hour < 19) return "மாலை";
  return "இரவு";
}

function together(first: Bilingual, second: Bilingual): Bilingual {
  return { ta: `${first.ta} ${second.ta}`, en: `${first.en} ${second.en}` };
}

/** A term in one language, with a form that fits a small square. */
export interface Term {
  readonly name: string;
  readonly short: string;
}

/** What the interface prints on squares, pieces and lists. */
export interface Terms {
  /** Twelve, Mesham first. */
  readonly signs: readonly Term[];
  readonly bodies: Readonly<Record<PieceId, Term>>;
  /** Twenty-seven, Ashwini first. */
  readonly nakshatras: readonly string[];
  readonly charts: Readonly<Record<ViewChart, string>>;
}

export function termsIn(language: Language): Terms {
  const both = (term: ShortTerm): Term => ({ name: term[language], short: term.short[language] });
  return {
    signs: Object.values(SIGNS).map(both),
    bodies: mapped(PIECES, both),
    nakshatras: NAKSHATRAS.map((term) => term[language]),
    charts: mapped(CHART_NAMES, (term) => term[language]),
  };
}
