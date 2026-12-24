import { nth } from "./bilingual.ts";
import type { CitedPart } from "./citation.ts";
import type { BoardChart, SignNumber, ViewChart, Wish } from "./contract.ts";
import { limbTerm } from "./limb-terms.ts";
import { grouped, lengthParts } from "./numbers.ts";
import type {
  AskTopic,
  BoardChange,
  BoardPart,
  LeftOutReason,
  Phrasebook,
  Placed,
  PracticalLimit,
  SquareReason,
  TamilDayName,
  WantedPiece,
} from "./phrasebook.ts";
import type { HouseOrigin, LimbName, SkyFact } from "./sky-facts.ts";
import {
  CALENDAR_MONTHS,
  CHART_NAMES,
  nakshatraTerm,
  PIECES,
  type PieceId,
  signTerm,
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

/** "Mars" as an object (செவ்வாயை மாற்று), "of Mars" (செவ்வாயின் ராசி) and "to Mars" (செவ்வாய்க்கு). */
interface PieceForms {
  readonly object: string;
  readonly of: string;
  readonly to: string;
}

const PIECE_FORMS: Readonly<Record<PieceId, PieceForms>> = {
  sun: { object: "சூரியனை", of: "சூரியனின்", to: "சூரியனுக்கு" },
  moon: { object: "சந்திரனை", of: "சந்திரனின்", to: "சந்திரனுக்கு" },
  mars: { object: "செவ்வாயை", of: "செவ்வாயின்", to: "செவ்வாய்க்கு" },
  mercury: { object: "புதனை", of: "புதனின்", to: "புதனுக்கு" },
  jupiter: { object: "குருவை", of: "குருவின்", to: "குருவுக்கு" },
  venus: { object: "சுக்கிரனை", of: "சுக்கிரனின்", to: "சுக்கிரனுக்கு" },
  saturn: { object: "சனியை", of: "சனியின்", to: "சனிக்கு" },
  rahu: { object: "ராகுவை", of: "ராகுவின்", to: "ராகுவுக்கு" },
  ketu: { object: "கேதுவை", of: "கேதுவின்", to: "கேதுவுக்கு" },
  lagnam: { object: "லக்னத்தை", of: "லக்னத்தின்", to: "லக்னத்திற்கு" },
};

/** For house 1 counted from one of these, which is its own sign. */
const WITH_ORIGIN: Readonly<Record<HouseOrigin, string>> = {
  lagnam: "லக்னத்தில்",
  moon: "சந்திரனுடன்",
  sun: "சூரியனுடன்",
  birthMoon: "ஜன்ம ராசியில்",
};

/** Before a house that is counted from one of these. */
const FROM_ORIGIN: Readonly<Record<HouseOrigin, string>> = {
  lagnam: PIECE_FORMS.lagnam.to,
  moon: PIECE_FORMS.moon.to,
  sun: PIECE_FORMS.sun.to,
  birthMoon: "ஜன்ம ராசிக்கு",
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

const signForms = (sign: number): SignForms => nth(Object.values(SIGN_FORMS), sign, "sign");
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

function inSign(piece: PieceId, chart: BoardChart, sign: number): string {
  if (chart !== "D1") return `${IN_CHART[chart]}${name(piece)} ${signForms(sign).in}`;
  if (piece === "lagnam") return `${signForms(sign).of} லக்னம்`;
  return `${signForms(sign).in} ${name(piece)}`;
}

function fact(value: SkyFact): string {
  switch (value.kind) {
    case "inSign":
      return inSign(value.piece, value.chart, value.sign);
    case "inHouse":
      return value.house === 1
        ? `${WITH_ORIGIN[value.from]} ${name(value.body)}`
        : `${FROM_ORIGIN[value.from]} ${nthOf(value.house)} வீட்டில் ${name(value.body)}`;
    case "together":
      return `${IN_CHART[value.chart]}${signForms(value.sign).in} ${value.bodies.map(name).join(", ")} சேர்க்கை`;
    case "vargottama":
      return `ராசி, நவாம்சம் இரண்டிலும் ${signForms(value.sign).in} ${name(value.body)} (வர்கோத்தமம்)`;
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
      return `${signForms(value.sign).in} ${name(value.body)} ${how}`;
    }
    case "clearOfSun":
      return `சூரியனிடமிருந்து விலகி நிற்கும் ${name(value.body)}`;
    case "limb":
      return limb(value.value);
    case "starCount": {
      const owner = "உரிமையாளரின் நட்சத்திரத்தி";
      return value.count === 1
        ? `${owner}லேயே ${name("moon")}`
        : `${owner}லிருந்து ${nthOf(value.count)} நட்சத்திரத்தில் ${name("moon")}`;
    }
    case "tamilDate":
      return `தமிழ்த் தேதி ${tamilDate(value.month, value.day)}`;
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
    case "noOpeningRule":
      return "கடை திறப்பதற்கான விதி எதையும் ஜோதிடர் எவரும் இன்னும் அங்கீகரிக்கவில்லை. எனவே இங்கே எந்த விதியும் பயன்படுத்தப்படவில்லை.";
    case "noRule":
      return "விதி எதையும் ஜோதிடர் எவரும் இன்னும் அங்கீகரிக்கவில்லை. எனவே தகவல்கள் மட்டுமே காட்டப்படுகின்றன.";
    case "clocksMove":
      return "அன்று கடிகாரங்கள் மாற்றப்படுகின்றன. இரண்டு முறை வரும் நேரத்தில் முதலாவதும், வராத நேரத்திற்குக் கடிகாரம் மாற்றப்படும் நொடியும் எடுத்துக்கொள்ளப்படுகின்றன.";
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
      return `${IN_CHART[value.chart]}${joined(object, signForms(value.to).to)}`;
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

/** A list of more signs than this would say less than one short sentence. */
const MOST_VISITS = 4;

function whyUnavailable({ body, chart, sign }: Placed, reason: SquareReason): string {
  switch (reason.kind) {
    case "linkedChart": {
      const charts = reason.charts.map((one) => IN_CHART[one] || "ராசிக் கட்டத்தில் ").join("");
      return `${charts}${name(body)} இருக்கும் இடத்தின்படி, ${IN_CHART[chart] || "ராசிக் கட்டத்தில் "}வேறு கட்டங்கள் பொருந்தும்.`;
    }
    case "staysNear":
      return `${PIECE_FORMS[body].to}ம் ${PIECE_FORMS[reason.body].to}ம் இடைப்பட்ட தொலைவு எப்போதும் சுமார் ${reason.degrees}° வரை மட்டுமே.`;
    case "notInRange": {
      const { visits } = reason;
      if (visits.length > MOST_VISITS || visits.length === 0) {
        return `இந்தத் தேதிகளில் ${IN_CHART[chart]}${name(body)} ${signForms(sign).to} வருவதில்லை.`;
      }
      const signs = visits.map((visited) => signTerm(visited).ta).join(", ");
      return `இந்தத் தேதிகளில் ${IN_CHART[chart]}${name(body)} இருக்கும் ${visits.length === 1 ? "ராசி" : "ராசிகள்"}: ${signs}.`;
    }
    case "othersNeverMeet":
      return "இதை எங்கே வைத்தாலும், இந்தத் தேதிகளில் மற்ற கிரகங்களின் அமைப்பு ஒன்றாக அமைவதில்லை.";
    case "neverWith": {
      const others = reason.pieces.map((one) => inSign(one.body, one.chart, one.sign));
      return `இந்தத் தேதிகளில் இந்தக் கட்டத்துடன் சேர்ந்து அமையாதவை: ${others.join("; ")}.`;
    }
    case "neverWithAll":
      return "இந்தத் தேதிகளில் இந்தக் கட்டம் மற்ற கிரகங்கள் ஒவ்வொன்றுடனும் சேரும், ஆனால் எல்லாவற்றுடனும் ஒரே நேரத்தில் சேர்வதில்லை.";
  }
}

function wanted({ piece, chart, where, wish, not }: WantedPiece): string {
  const place =
    where.kind === "signs"
      ? where.signs.map((sign) => signForms(sign).in).join(" அல்லது ")
      : where.from === "lagnam" && where.houses.join() === "1"
        ? WITH_ORIGIN.lagnam
        : `${PIECE_FORMS[where.from].to} ${where.houses.map(nthOf).join(" அல்லது ")} வீட்டில்`;
  const absent = not ? " இல்லாதது" : "";
  const preferred = wish === "prefer" ? ` (${WISHES.prefer})` : "";
  return `${IN_CHART[chart]}${place} ${name(piece)}${absent}${preferred}`;
}

const ASK_WHICH: Readonly<Record<AskTopic, string>> = {
  pieces: "எந்த அமைப்பைக் குறிப்பிடுகிறீர்கள்?",
  dates: "எந்தத் தேதிகளைக் குறிப்பிடுகிறீர்கள்?",
  hours: "எந்த நேரத்தைக் குறிப்பிடுகிறீர்கள்?",
  place: "எந்த ஊரைக் குறிப்பிடுகிறீர்கள்?",
  word: "இது எதைக் குறிக்கிறது?",
  spelling: "இதையா குறிப்பிட்டீர்கள்?",
};

const LEFT_OUT: Readonly<Record<LeftOutReason, string>> = {
  unknown: "பலகைக்குத் தெரியாத சொல்",
  incomplete: "இதனுடன் வர வேண்டிய சொல் இல்லை",
  contradiction: "மற்றவற்றுடன் சேர்ந்து அமையாது",
  noSuchDate: "1900 முதல் 2099 வரை உள்ள தேதி இல்லை",
  tooManyBoards: "மிகப் பல அமைப்புகள் வருகின்றன. லக்னத்தைச் சொன்னால் குறையும்",
  tooManyReadings: "பல விதமாகப் பொருள் கொள்ளலாம். ஒவ்வொரு வரியாகக் கேளுங்கள்",
  noRoom: "புரிந்தது, ஆனால் பலகையில் இதற்கு இன்னும் இடம் இல்லை",
  singleMoment: "தொடக்கமும் முடிவும் சொல்லுங்கள். எடுத்துக்காட்டு: 10 முதல் 11 வரை",
  feastDate: "இந்தப் பண்டிகையின் தேதியைச் சொல்லுங்கள்",
  otherPurpose: "இப்போது கடை அல்லது தொழில் திறப்புக்கு மட்டுமே நேரம் பார்க்கலாம்",
  weekday: "கிழமையைத் தேர்ந்தெடுக்கும் வசதி பலகையில் இன்னும் இல்லை",
  timeToSkip: "இந்தச் செயலி நல்ல நேரங்களையே காட்டும்",
};

const BOARD_PARTS: Readonly<Record<BoardPart, string>> = {
  pieces: "கிரகங்கள்",
  dates: "தேதிகள்",
  to: "கடைசி நாள்",
  place: "ஊர்",
  hours: "நேரம்",
};

const OFFER = "கிரக அமைப்பு அமையும் நாட்களையும், கடை அல்லது தொழில் திறக்க நல்ல நேரத்தையும் இதில் தேடலாம்.";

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
  allTheTime: () => "முழு நேரமும்",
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
  placed: inSign,
  placement: (id, chart, sign, wish) => `${inSign(id, chart, sign)} (${WISHES[wish]})`,

  wanted,
  allOf: (texts) => texts.join("; "),
  anyOf: (texts) => texts.join(" அல்லது "),
  opening: () => "கடை அல்லது தொழில் திறப்பு",
  ownerNakshatra: (nakshatra) => `உரிமையாளரின் நட்சத்திரம் ${nakshatraTerm(nakshatra).ta}`,
  everyWeek: () => "ஒவ்வொரு வாரமும் இந்தக் கிழமை",
  aNakshatra: () => "நட்சத்திரம்",
  askWhich: (topic) => ASK_WHICH[topic],
  leftOut: (reason) => LEFT_OUT[reason],
  keptAsBefore: (parts) =>
    `கேள்வியில் இல்லாததால் முன்பு போலவே உள்ளவை: ${parts.map((part) => BOARD_PARTS[part]).join(", ")}.`,
  notAnswered: () => `இதைப் பற்றிய கேள்விகளுக்கு இந்தச் செயலி பதில் தருவதில்லை. ${OFFER}`,
  notAnsweredHealth: () =>
    `உடல்நலம் பற்றிய கேள்விகளுக்கு இந்தச் செயலி பதில் தருவதில்லை. மருத்துவரிடம் கேட்பதே சரியானது. ${OFFER}`,
  doctorFirst: () =>
    "திட்டமிட்ட பிரசவத்திற்கு மருத்துவர் குறிக்கும் நேர எல்லையே முதன்மையானது. அந்த எல்லைக்குள் நேரம் தேடும் வசதி அடுத்த பதிப்புகளில் வரும்.",
  questionTooLong: (limit) =>
    `இது ${grouped(limit)} எழுத்துகளை விட நீளமாக உள்ளது. ஓரிரு வரிகளில் கேளுங்கள்.`,
  nothingUnderstood: () =>
    "இதிலிருந்து எதுவும் இன்னும் பலகைக்கு வரவில்லை. எடுத்துக்காட்டைப் போல ஒரு கிரகமும் ராசியும் எழுதுங்கள்.",
  reachOut: () =>
    "இதை எழுதியதற்கு நன்றி. நீங்கள் முக்கியமானவர். இதை நீங்கள் தனியாகச் சுமக்க வேண்டியதில்லை. நம்பிக்கையான ஒருவரிடம் இப்போதே பேசுங்கள், அவருடன் இருங்கள். உங்கள் பாதுகாப்பு குறித்துச் சிறிது ஐயம் இருந்தாலும், உள்ளூர் அவசர உதவி எண்ணை உடனே அழையுங்கள்.",
  callForSupport: (number) => `இந்தியாவில் டெலி மனஸ் எண் ${number}: இரவும் பகலும் இலவசம்`,

  inBothCharts: (facts) => `இரண்டு ஜாதகங்களிலும் ${facts.join("; ")}`,
  onBoardAndInChart: (facts) => `உங்கள் பலகையிலும் இவரது ஜாதகத்திலும் ${facts.join("; ")}`,
  rarity: ({ having, among, exact }) => {
    if (among === 1) return "இந்தத் தொகுப்பில் உள்ள அனைவருக்கும் இது உண்டு";
    if (having === among) return "இந்தத் தொகுப்பில் கிட்டத்தட்ட அனைவருக்கும் இது உண்டு";
    const people = having === 1 ? "ஒருவருக்கு" : `${having} பேருக்கு`;
    return `இந்தத் தொகுப்பில் ${exact ? "" : "சுமார் "}${grouped(among)} பேரில் ${people} இது உண்டு`;
  },
};
