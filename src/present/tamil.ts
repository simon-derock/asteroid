import { nth } from "./bilingual.ts";
import type { CitedPart } from "./citation.ts";
import type { BoardChart, SignNumber, ViewChart, Wish } from "./contract.ts";
import { limbTerm } from "./limb-terms.ts";
import { grouped, lengthParts } from "./numbers.ts";
import type {
  BoardChange,
  Phrasebook,
  PracticalLimit,
  SquareReason,
  TamilDayName,
} from "./phrasebook.ts";
import type { HouseOrigin, LimbName, SkyFact } from "./sky-facts.ts";
import {
  CALENDAR_MONTHS,
  CHART_NAMES,
  nakshatraTerm,
  PIECES,
  type PieceId,
  tamilMonthTerm,
  tamilPartOfDay,
  weekdayTerm,
} from "./terms.ts";

// Tamil changes the end of a noun where English puts a preposition, so the forms that sentences
// need are written out here for a Tamil reader to check, instead of being built by rules.
// Facts have no verb, as in Tamil almanacs ("கடகத்தில் குரு உச்சம்"). That is natural, and it avoids
// choosing between இருக்கிறது and the respectful இருக்கிறார் for a planet.

/** "in" (கடகத்தில்), "to" (கடகத்திற்கு), and the form before a noun (கடக லக்னம்). */
interface SignForms {
  readonly in: string;
  readonly to: string;
  readonly of: string;
}

const SIGN_FORMS: Readonly<Record<SignNumber, SignForms>> = {
  1: { in: "மேஷத்தில்", to: "மேஷத்திற்கு", of: "மேஷ" },
  2: { in: "ரிஷபத்தில்", to: "ரிஷபத்திற்கு", of: "ரிஷப" },
  3: { in: "மிதுனத்தில்", to: "மிதுனத்திற்கு", of: "மிதுன" },
  4: { in: "கடகத்தில்", to: "கடகத்திற்கு", of: "கடக" },
  5: { in: "சிம்மத்தில்", to: "சிம்மத்திற்கு", of: "சிம்ம" },
  6: { in: "கன்னியில்", to: "கன்னிக்கு", of: "கன்னி" },
  7: { in: "துலாத்தில்", to: "துலாத்திற்கு", of: "துலா" },
  8: { in: "விருச்சிகத்தில்", to: "விருச்சிகத்திற்கு", of: "விருச்சிக" },
  9: { in: "தனுசில்", to: "தனுசுக்கு", of: "தனுசு" },
  10: { in: "மகரத்தில்", to: "மகரத்திற்கு", of: "மகர" },
  11: { in: "கும்பத்தில்", to: "கும்பத்திற்கு", of: "கும்ப" },
  12: { in: "மீனத்தில்", to: "மீனத்திற்கு", of: "மீன" },
};

/** "Mars" as the object of a verb (செவ்வாயை மாற்று) and "of Mars" (செவ்வாயின் ராசி). */
interface PieceForms {
  readonly object: string;
  readonly of: string;
}

const PIECE_FORMS: Readonly<Record<PieceId, PieceForms>> = {
  sun: { object: "சூரியனை", of: "சூரியனின்" },
  moon: { object: "சந்திரனை", of: "சந்திரனின்" },
  mars: { object: "செவ்வாயை", of: "செவ்வாயின்" },
  mercury: { object: "புதனை", of: "புதனின்" },
  jupiter: { object: "குருவை", of: "குருவின்" },
  venus: { object: "சுக்கிரனை", of: "சுக்கிரனின்" },
  saturn: { object: "சனியை", of: "சனியின்" },
  rahu: { object: "ராகுவை", of: "ராகுவின்" },
  ketu: { object: "கேதுவை", of: "கேதுவின்" },
  lagnam: { object: "லக்னத்தை", of: "லக்னத்தின்" },
};

/** `to` counts houses (சந்திரனுக்கு 4-ஆம் வீடு). `with` is for house 1, the origin's own sign. */
const ORIGIN_FORMS: Readonly<Record<HouseOrigin, { readonly to: string; readonly with: string }>> =
  {
    lagnam: { to: "லக்னத்திற்கு", with: "லக்னத்தில்" },
    moon: { to: "சந்திரனுக்கு", with: "சந்திரனுடன்" },
    sun: { to: "சூரியனுக்கு", with: "சூரியனுடன்" },
  };

const IN_CHART: Readonly<Record<BoardChart, string>> = {
  D1: "",
  D9: "நவாம்சத்தில் ",
  D10: "தசாம்சத்தில் ",
};

const CITED_PARTS: Readonly<Record<CitedPart, string>> = {
  firstHalf: "முதல் பாதி",
  secondHalf: "இரண்டாம் பாதி",
  firstPart: "முதல் பகுதி",
  secondPart: "இரண்டாம் பகுதி",
  note: "அடிக்குறிப்பு",
};

const WISHES: Readonly<Record<Wish, string>> = { must: "கட்டாயம்", prefer: "விருப்பம்" };

const month = (number: number): string => nth(CALENDAR_MONTHS, number, "month").ta;
const name = (id: PieceId): string => PIECES[id].ta;
const nthOf = (number: number): string => `${number}-ஆம்`;

/** நவாம்சம் becomes நவாம்ச before லக்னம். */
const beforeNoun = (chart: ViewChart): string => CHART_NAMES[chart].ta.replace(/ம்$/u, "");

/**
 * After an object or a "to", a following க, ச, த or ப is written double:
 * சனியை + சிம்மத்திற்கு is சனியைச் சிம்மத்திற்கு.
 */
function joined(first: string, second: string): string {
  const hard = /^[கசதப]/u.exec(second);
  return hard === null ? `${first} ${second}` : `${first}${hard[0]}் ${second}`;
}

function clock(minute: number): string {
  const hour = Math.floor(minute / 60);
  return `${tamilPartOfDay(hour)} ${hour % 12 || 12}:${String(minute % 60).padStart(2, "0")}`;
}

const date: Phrasebook["date"] = ({ year, month: number, day }) =>
  `${day} ${month(number)} ${year}`;

const tamilDate: Phrasebook["tamilDate"] = (number, day) => `${tamilMonthTerm(number).ta} ${day}`;

function tamilDay({ weekday, date: counted }: TamilDayName): string {
  const day = weekdayTerm(weekday).ta;
  return counted === undefined ? day : `${day}, ${tamilDate(counted.month, counted.day)}`;
}

function limb(value: LimbName): string {
  switch (value.limb) {
    case "vaaram":
      return weekdayTerm(value.number).ta;
    case "tithi":
      return `${limbTerm("tithi", value.number).ta} திதி`;
    case "nakshatra":
      return `${limbTerm("nakshatra", value.number).ta} நட்சத்திரம்`;
    case "yoga":
      return `${limbTerm("yoga", value.number).ta} எனும் யோகம்`;
    case "karana":
      return `${limbTerm("karana", value.number).ta} எனும் கரணம்`;
  }
}

function inSign(piece: PieceId, chart: BoardChart, sign: SignNumber): string {
  if (chart !== "D1") return `${IN_CHART[chart]}${name(piece)} ${SIGN_FORMS[sign].in}`;
  if (piece === "lagnam") return `${SIGN_FORMS[sign].of} லக்னம்`;
  return `${SIGN_FORMS[sign].in} ${name(piece)}`;
}

function fact(value: SkyFact): string {
  switch (value.kind) {
    case "inSign":
      return inSign(value.piece, value.chart, value.sign);
    case "inHouse": {
      const from = ORIGIN_FORMS[value.from];
      return value.house === 1
        ? `${from.with} ${name(value.body)}`
        : `${from.to} ${nthOf(value.house)} வீட்டில் ${name(value.body)}`;
    }
    case "together":
      return `${IN_CHART[value.chart]}${SIGN_FORMS[value.sign].in} ${value.bodies.map(name).join(", ")} சேர்க்கை`;
    case "vargottama":
      return `ராசி, நவாம்சம் இரண்டிலும் ${SIGN_FORMS[value.sign].in} ${name(value.body)} (வர்கோத்தமம்)`;
    case "aspectsBody":
      return `${name(value.to)} மீது ${name(value.from)} பார்வை`;
    case "aspectsHouse":
      return `${nthOf(value.house)} வீட்டின் மீது ${name(value.from)} பார்வை`;
    case "ownsHouse": {
      const houses = value.houses.length === 1 ? "வீட்டின்" : "வீடுகளின்";
      return `${value.houses.map(nthOf).join(", ")} ${houses} அதிபதி ${name(value.body)}`;
    }
    case "dignity": {
      const how = value.dignity === "exalted" ? "உச்சம்" : "ஆட்சி";
      return `${SIGN_FORMS[value.sign].in} ${name(value.body)} ${how}`;
    }
    case "clearOfSun":
      return `சூரியனிடமிருந்து விலகி நிற்கும் ${name(value.body)}`;
    case "limb":
      return limb(value.value);
  }
}

function limit(value: PracticalLimit): string {
  switch (value.kind) {
    case "birthTimeWithin":
      return `பிறந்த நேரம் ஏறத்தாழ ${value.minutes} நிமிடத் துல்லியத்தில் தெரியும்.`;
    case "birthTimeUnknown":
      return "பிறந்த நேரம் தெரியாததால், அந்த நாள் முழுவதும் மாறாதவை மட்டுமே காட்டப்படுகின்றன.";
    case "placeUnknown":
      return "ஊர் இன்னும் தேர்ந்தெடுக்கப்படவில்லை. எனவே சூரிய உதயமும் லக்னமும் காட்டப்படவில்லை.";
    case "nearSunrise":
      return `இந்த நேரம் சூரிய உதயத்திலிருந்து (${clock(value.sunrise)}) ${value.within} நிமிடங்களுக்குள் உள்ளது. எனவே பொருந்தக்கூடிய இரண்டு தமிழ் நாட்களும் காட்டப்படுகின்றன: ${value.days.map(tamilDay).join(" அல்லது ")}.`;
    case "noSunrise":
      return "இந்தத் தேதியில் இந்த ஊரில் சூரியன் உதிப்பதில்லை. எனவே தமிழ் நாள் காட்டப்படவில்லை.";
    case "oldZoneRecords":
      return "1970-க்கு முந்தைய தேதிகளுக்கு, ஒவ்வொரு நேர மண்டலத்தின் முதன்மை நகரத்தின் கடிகாரப் பதிவுகள் மட்டுமே உறுதிசெய்யப்பட்டவை.";
    case "monthNearSunset":
      return `சூரியன் புதிய ராசிக்குள் நுழையும் நேரமும் சூரிய அஸ்தமனமும் ஒரு நிமிட இடைவெளிக்குள் உள்ளன. எனவே ${tamilMonthTerm(value.month).ta} மாதம் ஒரு நாள் ${value.couldBegin === "earlier" ? "முன்னதாகத்" : "பின்னதாகத்"} தொடங்குவதாகவும் கொள்ளலாம்.`;
    case "dateInChennai":
      return `சென்னையில் தமிழ்த் தேதி ${tamilDate(value.month, value.day)}.`;
    case "noLagnam":
      return "வட, தென் துருவங்களுக்கு இவ்வளவு அருகில் உள்ள ஊர்களுக்கு லக்னம் காட்டப்படுவதில்லை.";
    case "d60Lagnam":
      return `${beforeNoun("D60")} லக்னம் சுமார் 2 நிமிடங்களுக்கு ஒருமுறை மாறும்.`;
    case "dasaDates":
      return `பிறந்த நேரம் ஒரு நிமிடம் மாறினால், இந்தத் தேதிகள் ${value.days === 1 ? "ஒரு நாள்" : `${value.days} நாட்கள்`} வரை மாறலாம்.`;
    case "datesCovered":
      return `${value.from} முதல் ${value.to} வரை உள்ள தேதிகளுக்குக் கணக்கிடலாம்.`;
    case "doctorsRange":
      return "மருத்துவர் குறித்த நேர எல்லைக்குள் உள்ள நேரங்கள் மட்டுமே காட்டப்படுகின்றன. மருத்துவரின் முடிவே முதன்மையானது.";
  }
}

/** Without its verb. `CHANGE_VERBS` has the verb for "and then" and for "if". */
function change(value: BoardChange): string {
  switch (value.kind) {
    case "move": {
      const { object } = PIECE_FORMS[value.piece];
      return `${IN_CHART[value.chart]}${joined(object, SIGN_FORMS[value.to].to)}`;
    }
    case "takeOff":
      return `${IN_CHART[value.chart]}${PIECE_FORMS[value.piece].object}`;
    case "makePrefer":
      return `${IN_CHART[value.chart]}${PIECE_FORMS[value.piece].object} ‘${WISHES.prefer}’ என`;
    case "widenDates":
      return `${date(value.from)} முதல் ${date(value.to)} வரை`;
    case "anyHour":
      return "நாளின் எல்லா நேரத்திலும்";
  }
}

const CHANGE_VERBS: Readonly<Record<BoardChange["kind"], readonly [then: string, if_: string]>> = {
  move: ["மாற்றி", "மாற்றினால்"],
  takeOff: ["எடுத்துவிட்டு", "எடுத்துவிட்டால்"],
  makePrefer: ["மாற்றி", "மாற்றினால்"],
  widenDates: ["தேடி", "தேடினால்"],
  anyHour: ["தேடி", "தேடினால்"],
};

/** "Move A, move B and …" is one long "if" in Tamil: A-ஐ மாற்றி, B-ஐ மாற்றினால். */
function suggestion(changes: readonly BoardChange[], count: number): string {
  const steps = changes.map((value, index) => {
    const [then, if_] = CHANGE_VERBS[value.kind];
    return `${change(value)} ${index === changes.length - 1 ? if_ : then}`;
  });
  const times = count === 1 ? "ஒரு நல்ல நேரம்" : `${grouped(count)} நல்ல நேரங்கள்`;
  return `${steps.join(", ")} ${times} உண்டு`;
}

function whyUnavailable(reason: SquareReason): string {
  switch (reason.kind) {
    case "staysNearSun":
      return `${name(reason.body)} எப்போதும் சூரியனிலிருந்து சுமார் ${reason.degrees}° தொலைவுக்குள்ளேயே இருக்கும்.`;
    case "notOnTheseDates":
      return `இந்தத் தேதிகளில் ${name(reason.piece)} ${SIGN_FORMS[reason.sign].to} வருவதில்லை.`;
    case "linkedCharts":
      return `${inSign(reason.piece, "D1", reason.signInD1)} என்றால், ${IN_CHART[reason.chart]}வேறு கட்டங்கள் பொருந்தும்.`;
    case "withOtherPieces":
      return "இந்தத் தேதிகளில் இந்தக் கட்டமும் மற்ற கிரகங்களின் அமைப்பும் ஒன்றாக அமைவதில்லை.";
  }
}

export const TAMIL: Phrasebook = {
  clock,
  date,
  dateWithoutYear: ({ month: number, day }) => `${day} ${month(number)}`,
  dateAndClock: (day, time) => `${day}, ${time}`,
  weekdayAndDate: (weekday, day) => `${day}, ${weekdayTerm(weekday).ta}`,
  tamilDate,
  at: (time) => `${time} மணிக்கு`,
  until: (end) => `${end} வரை`,
  since: (start) => `${start} முதல்`,
  fromTo: (start, end) => `${start} முதல் ${end} வரை`,
  length: (total) => {
    const { days, hours, minutes } = lengthParts(total);
    const parts = [
      days > 0 ? `${grouped(days)} ${days === 1 ? "நாள்" : "நாட்கள்"}` : "",
      hours > 0 ? `${hours} மணி நேரம்` : "",
      minutes > 0 ? `${minutes} நிமிடம்` : "",
    ];
    return parts.filter((part) => part !== "").join(" ") || "ஒரு நிமிடத்திற்குள்";
  },

  nakshatraAndPada: (nakshatra, pada) => `${nakshatraTerm(nakshatra).ta} ${nthOf(pada)} பாதம்`,
  holds: (id, chart, span) => {
    const inChart = chart === "D1" ? "" : `${joined(beforeNoun(chart), "கட்டத்தில்")} `;
    const what = id === "lagnam" ? name(id) : `${PIECE_FORMS[id].of} ராசி`;
    return `${inChart}${what} ${span} மாறாது.`;
  },

  fact,
  reason: (facts) => `${facts.join("; ")}.`,
  everyConditionMet: () => "இந்த விதியின் எல்லா நிபந்தனைகளும் பொருந்துகின்றன.",
  source: (title, { unit, numbers, several, part }) => {
    const [one, more] = unit === "verse" ? ["செய்யுள்", "செய்யுட்கள்"] : ["பக்கம்", "பக்கங்கள்"];
    return `${title}, ${several ? more : one} ${numbers}${part ? `, ${CITED_PARTS[part]}` : ""}`;
  },
  inThisChart: (rule) => `இந்த ஜாதகத்தில் ${rule} உள்ளது.`,
  notInThisChart: (rule) => `இந்த ஜாதகத்தில் ${rule} இல்லை.`,
  supportiveOnly: () => "ஆஸ்டிராய்டு சாதகமான அம்சங்களை மட்டுமே காட்டும்.",
  thisChartHas: () => "இந்த ஜாதகத்தில் உள்ளவை:",
  thisChartShows: (facts) => `இந்த ஜாதகத்தில் உள்ளவை: ${facts.join("; ")}.`,

  limit,

  repeatedTime: (time) =>
    `அன்று கடிகாரங்கள் பின்னோக்கித் திருப்பப்பட்டதால், ${time} மணி இரண்டு முறை வந்தது. உங்கள் நேரம் எது?`,
  firstOfTwo: (time) => `முதலில் வந்த ${time}, கடிகாரம் திருப்பப்படும் முன்`,
  secondOfTwo: (time) => `இரண்டாவதாக வந்த ${time}, கடிகாரம் திருப்பப்பட்ட பின்`,
  skippedTime: (time) =>
    `அன்று கடிகாரங்கள் முன்னோக்கித் திருப்பப்பட்டதால், ${time} மணி வரவே இல்லை. எந்தக் கடிகாரத்தில் பார்த்த நேரம் இது?`,
  clockNotYetMoved: (time) => `இன்னும் திருப்பப்படாத கடிகாரத்தில் ${time}`,
  clockAlreadyMoved: (time) => `ஏற்கனவே முன்னோக்கித் திருப்பப்பட்ட கடிகாரத்தில் ${time}`,

  suggestion,
  whyUnavailable,
  placement: (id, chart, sign, wish) => `${inSign(id, chart, sign)} (${WISHES[wish]})`,

  inBothCharts: (facts) => `இரண்டு ஜாதகங்களிலும் ${facts.join("; ")}`,
  onBoardAndInChart: (facts) => `உங்கள் பலகையிலும் இவரது ஜாதகத்திலும் ${facts.join("; ")}`,
  rarity: ({ having, among, exact }) => {
    if (among === 1) return "இந்தத் தொகுப்பில் உள்ள அனைவருக்கும் இது உண்டு";
    if (having === among) return "இந்தத் தொகுப்பில் கிட்டத்தட்ட அனைவருக்கும் இது உண்டு";
    const people = having === 1 ? "ஒருவருக்கு" : `${having} பேருக்கு`;
    return `இந்தத் தொகுப்பில் ${exact ? "" : "சுமார் "}${grouped(among)} பேரில் ${people} இது உண்டு`;
  },
};
