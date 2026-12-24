// Every name and common spelling by which people may type a term. They are only read, never shown,
// so they are not held to the glossary's one approved form. English is in lower case.
//
// Two different terms can share a name: வியாழன் is Jupiter and Thursday, கார்த்திகை is a nakshatra
// and a month. Within one group a name always means one entry.
import { type Bilingual, type Exactly, mapped } from "./bilingual.ts";
import type { SignNumber, ViewChart } from "./contract.ts";
import {
  CALENDAR_MONTHS,
  CHART_NAMES,
  NAKSHATRAS,
  PAKSHA_TITHIS,
  PAKSHAS,
  PIECES,
  type PieceId,
  SIGNS,
  TAMIL_MONTHS,
  TITHIS,
  WEEKDAYS,
} from "./terms.ts";

const PIECE_SPELLINGS: Readonly<Record<PieceId, string>> = {
  sun: "surya, suriya, suriyan, sooriyan, sooriya, ravi, சூர்யன், ஆதவன், ரவி, கதிரவன்",
  moon: "chandra, chandran, chandiran, sandhiran, santhiran, நிலவு, நிலா",
  mars: "sevvai, sevvaai, chevvai, mangal, mangala, kuja, angaraka, angaragan, செவ்வாய்க்கிரகம், அங்காரகன், குஜன், மங்களன்",
  mercury: "budha, budhan, budan, puthan, pudhan, bhudhan",
  jupiter: "guru, brihaspati, brahaspati, viyazhan, viyalan, vyazhan, வியாழன், பிரகஸ்பதி, குருபகவான்",
  venus: "sukra, shukra, sukran, sukkiran, sukiran, shukran, வெள்ளி, சுக்ரன்",
  saturn: "sani, shani, sani bhagavan, சனீஸ்வரன், சனிபகவான், சனைச்சரன்",
  rahu: "raahu, ragu, raghu, இராகு",
  ketu: "kethu, kedhu, கேதுபகவான்",
  lagnam: "lagna, laknam, lagnum, ascendant, rising sign, rising, asc, லக்கினம், இலக்கினம், இலக்னம், லக்ன",
};

const SIGN_SPELLINGS: Readonly<Record<SignNumber, string>> = {
  1: "mesha, mesam, aries, மேஷ, மேசம்",
  2: "rishaba, rishabham, rishabha, vrishabha, vrishabham, taurus, ரிஷப, இடபம், விருஷபம்",
  3: "mithuna, midhunam, midhuna, gemini, மிதுன",
  4: "kadaga, kataka, katakam, kadakam, karka, karkata, karkadagam, cancer, கடக, கற்கடகம், கர்க்கடகம்",
  5: "simma, simha, simham, leo, சிம்ம",
  6: "kanya, kanniya, virgo, கன்னியா, கன்யா",
  7: "thula, tula, tulam, thulaam, libra, துலா",
  8: "viruchiga, viruchikam, viruchigham, vrischika, vrishchika, vrischikam, scorpio, விருச்சிக, விருட்சிகம்",
  9: "dhanus, dhanur, dhanu, danusu, thanusu, dhanush, sagittarius, தனுஷ், தனுர்",
  10: "makara, makaram, magara, capricorn, மகர",
  11: "kumba, kumbha, kumbham, aquarius, கும்ப",
  12: "meena, meen, mina, minam, pisces, மீன",
};

const NAKSHATRA_SPELLINGS: Exactly<27, string> = [
  "aswini, asvini, ashvini, aswathi, asuwini, அசுவினி, அச்சுவினி, அஸ்வதி, அசுவதி",
  "barani",
  "krithigai, krittika, kritika, karthika, kiruthigai, கிருத்திகை, கிருத்திகா",
  "rogini, உரோகிணி, ரோஹிணி",
  "mirugasirisham, mrigashira, mrigasira, mrigasirisha, mirugasirisam, mirugaseerisham, மிருகசீரிஷம், மிருகசிரீடம், மிருகசீர்ஷம்",
  "thiruvadhirai, tiruvathirai, tiruvadirai, thiruvadirai, ardra, arudra, ஆதிரை, ஆருத்ரா",
  "punarpusam, punarvasu, புனர்வசு, புணர்பூசம்",
  "pusam, pushya, pushyam, பூச, புஷ்யம்",
  "ayiliyam, aayilyam, ashlesha, aslesha, ஆயிலியம், ஆயில்ய",
  "makam, magha, makham, maham, மக, மகா",
  "puram, purva phalguni, poorva phalguni, பூர",
  "uttiram, uthram, uttara phalguni, uthara phalguni, உத்தரம், உத்திர",
  "hastam, hasta, astham, atham, ஹஸ்தம், அத்தம், ஹஸ்த",
  "chitra, chithra, chittirai, chitirai, சித்ரா, சித்திரா",
  "swati, svati, suvathi, swaathi, ஸ்வாதி, சோதி",
  "visagam, vishakha, visakha, vishakam, விசாக, விஷாகம்",
  "anuradha, anusam, anushham, அனுசம், அனுராதா, அனுஷ",
  "jyeshta, jyeshtha, jyestha, கேட்ட, ஜேஷ்டா",
  "mula, moola, mulam, மூல, மூலா",
  "puradam, purva ashadha, purvashada, poorvashada, பூராட",
  "uttiradam, uthradam, uttara ashadha, uttarashada, உத்ராடம், உத்திராட",
  "tiruvonam, onam, shravana, sravanam, shravanam, ஓணம், சிரவணம், திருவோண",
  "dhanishta, dhanishtha, avitam, danishta, அவிட்ட, தனிஷ்டா",
  "sadayam, shatabhisha, satabhisha, sadhayam, சதய, சதையம்",
  "purattathi, purattadhi, poorattadhi, purva bhadrapada",
  "uttirattathi, uthirattadhi, uthratathi, uttara bhadrapada, உத்தரட்டாதி, உத்ரட்டாதி",
  "revati, revathy",
];

const PAKSHA_SPELLINGS: Readonly<Record<keyof typeof PAKSHAS, string>> = {
  waxing: "waxing, shukla paksha, shukla, sukla, valar pirai, சுக்ல பட்சம், சுக்கில பட்சம், பூர்வ பட்சம்",
  waning: "waning, krishna paksha, krishna, thei pirai, theypirai, கிருஷ்ண பட்சம், அமர பட்சம், அபர பட்சம்",
};

const PAKSHA_TITHI_SPELLINGS: Exactly<14, string> = [
  "prathama, pratipada, pradhamai, prathamam, பிரதமா",
  "dvitiya, dwitiya, dwithiyai, thuthiyai, dvithiya, துதியை, த்விதியை",
  "tritiya, trithiya, thiruthiyai, triteeya, திரிதியை, த்ருதியை",
  "chaturthi, sathurthi, chavithi",
  "panjami, pancami",
  "shashti, shashthi, sasti, சட்டி, ஷஷ்டி",
  "saptami",
  "astami, அட்டமி",
  "nawami",
  "dashami, thasami, dhasami",
  "ekadashi, egadasi, yekadasi",
  "dvadashi, dwadasi, dwadashi, thuvadasi",
  "trayodashi, thrayodashi, thirayodasi, trayodasi, த்ரயோதசி",
  "chaturdashi, sathurthasi, chathurthasi, chaturdasi",
];

const MOON_TITHI_SPELLINGS: Readonly<Record<15 | 30, string>> = {
  15: "purnima, poornima, full moon, pournima, பூரணை, பௌர்ணிமை, முழுநிலவு",
  30: "amavasya, new moon, amaavaasai, அமாவாஸ்யை, அமாவாசியை, புதுநிலவு",
};

const WEEKDAY_SPELLINGS: Exactly<7, string> = [
  "nyayiru, gnayiru, gnayitru kizhamai, ஞாயிறு, ஞாயிறுகிழமை, ஞாயிற்று கிழமை",
  "mon, thingal, thingat kizhamai, திங்கள், திங்கள்கிழமை, திங்கட் கிழமை",
  "tue, tues, sevvai kizhamai, செவ்வாய், செவ்வாய்கிழமை, செவ்வாய் கிழமை",
  "wed, budhan kizhamai, புதன், புதன் கிழமை",
  "thu, thur, thurs, viyazhan kizhamai, வியாழன், வியாழன்கிழமை, வியாழக் கிழமை",
  "fri, velli, velli kizhamai, வெள்ளி, வெள்ளிகிழமை, வெள்ளிக் கிழமை",
  "sat, sani kizhamai, சனி, சனிகிழமை, சனிக் கிழமை",
];

const TAMIL_MONTH_SPELLINGS: Exactly<12, string> = [
  "chittirai, chitirai",
  "vaigasi, vaikaasi",
  "ani",
  "adi",
  "avani",
  "puratasi, purattaasi",
  "ippasi, aipasi",
  "karthikai",
  "markazhi, margali, markali",
  "tai",
  "masi",
  "",
];

const CALENDAR_MONTH_SPELLINGS: Exactly<12, string> = [
  "jan, சனவரி, ஜன",
  "feb, பெப்ரவரி, பிப்",
  "mar, மார்ச்சு",
  "apr, ஏப்",
  "",
  "jun, சூன்",
  "jul, சூலை",
  "aug, ஆகத்து, ஆகஸ்டு",
  "sep, sept, செப்",
  "oct, அக்",
  "nov, நவ",
  "dec, திசம்பர், டிச",
];

const CHART_SPELLINGS: Readonly<Record<ViewChart, string>> = {
  D1: "d1, d-1, raasi, rashi, birth chart, ராசி கட்டம், ராசிக்கட்டம்",
  D2: "d2, d-2, horai, ஹோரா, ஓரா",
  D3: "d3, d-3, drekkanam, dreshkana, திரேகாணம், த்ரேக்காணம்",
  D4: "d4, d-4, chaturthamsam, chathurthamsam, சதுர்த்தாம்ச",
  D7: "d7, d-7, saptamsam, sapthamsam, சப்தாம்ச",
  D9: "d9, d-9, navamsam, navamsha, navaamsam, நவாம்ச, நவாம்சக் கட்டம்",
  D10: "d10, d-10, dasamsam, dashamsha, dasamamsam, தசாம்ச, தசமாம்சம்",
  D12: "d12, d-12, dwadasamsam, dvadasamsa, துவாதசாம்ச",
  D16: "d16, d-16, shodasamsam, சோடசாம்ச, ஷோடசாம்சம்",
  D20: "d20, d-20, vimsamsam, விம்சாம்ச",
  D24: "d24, d-24, siddhamsa, chaturvimsamsam, சித்தாம்சம்",
  D27: "d27, d-27, bhamsa, nakshatramsa, பாம்சம், நட்சத்திராம்சம்",
  D30: "d30, d-30, thirimsamsam, trimsamsam, திரிம்சாம்ச",
  D40: "d40, d-40, chatvarimsamsa, சத்வாரிம்சாம்சம்",
  D45: "d45, d-45, akshavedamsam, அக்ஷவேதாம்சம்",
  D60: "d60, d-60, shastiamsa, shashtiamsam, சஷ்டியாம்ச, ஷஷ்டியாம்சம்",
};

/** Every accepted name of each term, its approved Tamil and English forms first. */
export interface AcceptedNames {
  readonly pieces: Readonly<Record<PieceId, readonly string[]>>;
  readonly signs: Readonly<Record<SignNumber, readonly string[]>>;
  /** Entry 0 is Ashwini. */
  readonly nakshatras: readonly (readonly string[])[];
  readonly pakshas: Readonly<Record<keyof typeof PAKSHAS, readonly string[]>>;
  /** Names that both halves of the month share. Entry 0 is Prathamai. */
  readonly pakshaTithis: readonly (readonly string[])[];
  readonly pournami: readonly string[];
  readonly amavasai: readonly string[];
  /** Entry 0 is Sunday. */
  readonly weekdays: readonly (readonly string[])[];
  /** Entry 0 is Chithirai. */
  readonly tamilMonths: readonly (readonly string[])[];
  /** Entry 0 is January. */
  readonly calendarMonths: readonly (readonly string[])[];
  readonly charts: Readonly<Record<ViewChart, readonly string[]>>;
}

const byKey = <K extends string | number>(
  terms: Readonly<Record<K, Bilingual>>,
  spellings: Readonly<Record<K, string>>,
) => mapped(terms, (term, key) => names(term, spellings[key]));

const inOrder = (terms: readonly Bilingual[], spellings: readonly string[]) =>
  terms.map((term, index) => names(term, spellings[index] ?? ""));

function names(term: Bilingual | undefined, spellings: string): readonly string[] {
  const approved = term === undefined ? [] : [term.ta, term.en.toLowerCase()];
  const others = spellings === "" ? [] : spellings.split(", ");
  return [...new Set([...approved, ...others])];
}

const ACCEPTED: AcceptedNames = {
  pieces: byKey(PIECES, PIECE_SPELLINGS),
  signs: byKey(SIGNS, SIGN_SPELLINGS),
  nakshatras: inOrder(NAKSHATRAS, NAKSHATRA_SPELLINGS),
  pakshas: byKey(PAKSHAS, PAKSHA_SPELLINGS),
  pakshaTithis: inOrder(PAKSHA_TITHIS, PAKSHA_TITHI_SPELLINGS),
  pournami: names(TITHIS[14], MOON_TITHI_SPELLINGS[15]),
  amavasai: names(TITHIS[29], MOON_TITHI_SPELLINGS[30]),
  weekdays: inOrder(WEEKDAYS, WEEKDAY_SPELLINGS),
  tamilMonths: inOrder(TAMIL_MONTHS, TAMIL_MONTH_SPELLINGS),
  calendarMonths: inOrder(CALENDAR_MONTHS, CALENDAR_MONTH_SPELLINGS),
  charts: byKey(CHART_NAMES, CHART_SPELLINGS),
};

export function acceptedNames(): AcceptedNames {
  return ACCEPTED;
}
