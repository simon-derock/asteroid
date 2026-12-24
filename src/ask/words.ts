import type { Sense } from "./sense.ts";

// The words of a question other than the names of planets, signs and months, which come from the
// glossary. Several words between commas are one phrase. Tamil words are listed without case
// endings; `endings.ts` takes those off. Spellings that sound alike need only one entry. After `~`
// come Tamil words in Latin letters, which have no fixed spelling and are compared by sound.

type WordList = readonly (readonly [sense: Sense, words: string])[];

const link = (name: Extract<Sense, { is: "link" }>["link"], side: "pre" | "post"): Sense => ({
  is: "link",
  link: name,
  side,
});

const LINKS: WordList = [
  [link("in", "pre"), "in, into, inside, at, on, during, enters, enter, entering"],
  [link("from", "pre"), "from, since, starting from, starting"],
  [
    link("from", "post"),
    "onwards, onward, on wards, முதல், இருந்து, இலிருந்து, ஆரம்பித்து, தொடங்கி ~ irundhu, mudhal",
  ],
  [link("to", "pre"), "to, through"],
  [
    link("until", "pre"),
    "until, till, up to, upto, by, no later than, by the end of, before the end of, until the end of, till the end of",
  ],
  [link("until", "post"), "வரை, வரைக்கும், வரையில், வரையிலும், வர ~ varai, varaikkum"],
  [link("before", "pre"), "before, prior to, earlier than"],
  [link("before", "post"), "முன், முன்பு, முன்பாக, முன்னாடி, முன்னால், முன்னர், முன்னாலே ~ munnadi, munbu"],
  [link("after", "pre"), "after, later than, past"],
  [
    link("after", "post"),
    "முடிந்த பிறகு, முடிந்த பின், முடிந்து, முடிஞ்ச பிறகு, முடிஞ்சு, ஆன பிறகு, பின், பின்பு, பின்னர், பிறகு, அப்புறம், அப்பறம், கழித்து, கழிச்சு, மேல், மேலே, மேல ~ piragu, appuram, kazhichu",
  ],
  [link("within", "pre"), "within"],
  [link("within", "post"), "உள், உள்ளே, உள்ள, உள்ளாக ~ ulla, kulla"],
  [link("between", "pre"), "between"],
  [link("between", "post"), "இடையே, இடையில், இடைப்பட்ட, நடுவில், நடுவுல, நடுவே"],
  [link("with", "pre"), "with, along with, together with"],
  [link("with", "post"), "உடன், கூட, கூடவே"],
  [link("and", "pre"), "and, plus, மற்றும், அத்துடன் ~ matrum"],
  [link("or", "pre"), "or, அல்லது, இல்லாட்டி, இல்லைன்னா, இல்லன்னா, இல்லேன்னா, இல்லையென்றால் ~ allathu, alladhu"],
];

const PAUSES: WordList = [[{ is: "mark", mark: "comma" }, "but, ஆனால், ஆனா, but also"]];

const CALENDAR: WordList = [
  [{ is: "unit", unit: "day" }, "day, days, நாள், நாட்கள், நாளு ~ naal"],
  [{ is: "unit", unit: "week" }, "week, weeks, வாரம், வாரங்கள் ~ vaaram, varam"],
  [{ is: "unit", unit: "month" }, "month, months, மாதம், மாதங்கள், மாசம் ~ maasam, matham, maadham"],
  [
    { is: "unit", unit: "year" },
    "year, years, yr, yrs, வருடம், வருடங்கள், வருஷம், வருஷங்கள், ஆண்டு, ஆண்டுகள் ~ varusham, varudam, aandu",
  ],
  [{ is: "which", step: 1 }, "next, following, அடுத்த, அடுத்து ~ adutha, aduththa"],
  [
    { is: "which", step: 1, coming: true },
    "coming, upcoming, வரும், வருகிற, வருகின்ற, வர்ற, வரும், எதிர்வரும், வரப்போகிற ~ varra, varugira",
  ],
  [{ is: "which", step: 0 }, "this, current, இந்த, நடப்பு ~ indha, intha"],
  [{ is: "which", step: -1 }, "last, previous, போன, கடந்த, சென்ற, முந்தைய ~ pona, kadantha"],
  [
    { is: "dayFromToday", days: 0 },
    "today, இன்று, இன்றைக்கு, இன்னைக்கு, இன்னிக்கு, இன்றைய ~ innaiku, indru",
  ],
  [{ is: "dayFromToday", days: 1 }, "tomorrow, tmrw, நாளை, நாளைக்கு, நாளைய ~ naalai, nalaiku"],
  [
    { is: "dayFromToday", days: 2 },
    "day after tomorrow, the day after tomorrow, நாளை மறுநாள், நாளை மறுதினம், நாளன்று, நாளன்னைக்கு, நாளாநாள்",
  ],
  [{ is: "dayFromToday", days: -1 }, "yesterday, நேற்று, நேத்து, நேத்திக்கு"],
  [
    { is: "partOfTime" },
    "early, late, mid, middle of, end of, beginning of, start of, first half of, second half of, கடைசி, கடைசில, இறுதி, ஆரம்பத்தில், ஆரம்பத்துல, தொடக்கத்தில், மத்தியில், மத்தில",
  ],
  [{ is: "dateWord" }, "date, dates, தேதி, தேதிகள், தேதியன்று ~ thethi, thedhi"],
  [
    { is: "feast", tamil: true, month: 10, day: 1 },
    "pongal, thai pongal, பொங்கல், தைப்பொங்கல், தை பொங்கல்",
  ],
  [
    { is: "feast", tamil: true, month: 4, day: 18 },
    "aadi perukku, aadiperukku, ஆடிப்பெருக்கு, ஆடி பெருக்கு",
  ],
  [
    { is: "feast", tamil: true, month: 1, day: 1 },
    "tamil new year, puthandu, தமிழ்ப் புத்தாண்டு, சித்திரை திருநாள், புத்தாண்டு",
  ],
  [
    { is: "feast", tamil: false, month: 1, day: 1 },
    "new year, new years day, new year day, ஆங்கிலப் புத்தாண்டு, புத்தாண்டு",
  ],
  [{ is: "feast", tamil: false, month: 12, day: 25 }, "christmas, xmas, கிறிஸ்துமஸ், கிறிஸ்மஸ்"],
  [
    { is: "beyond", what: "festivalDate" },
    "diwali, deepavali, dipavali, தீபாவளி, navaratri, navarathri, நவராத்திரி, ayudha puja, ayudha poojai, ஆயுத பூஜை, vijayadasami, விஜயதசமி, ramzan, ramadan, ரம்ஜான், eid, easter, ஈஸ்டர், onam, ஓணம் பண்டிகை, vinayagar chathurthi, விநாயகர் சதுர்த்தி, krishna jayanthi, கிருஷ்ண ஜெயந்தி, thaipusam, தைப்பூசம், shivaratri, சிவராத்திரி, akshaya tritiya, அட்சய திருதியை, karthigai deepam, கார்த்திகை தீபம், ugadi, holi",
  ],
];

const REGIONS: WordList = [
  [
    { is: "region", zone: "Asia/Kolkata" },
    "tamil nadu, tamilnadu, india, தமிழ்நாடு, தமிழ் நாடு, தமிழகம், இந்தியா",
  ],
];

const CLOCK: WordList = [
  [
    { is: "dayPart", part: "earlyMorning" },
    "early morning, dawn, அதிகாலை, விடியற்காலை, விடியகாலை, விடிகாலை, பிரம்ம முகூர்த்தம்",
  ],
  [
    { is: "dayPart", part: "morning" },
    "morning, mornings, forenoon, காலை, காலைநேரம், முற்பகல், காலங்காத்தால ~ kaalai, kalaiyil",
  ],
  [
    { is: "dayPart", part: "afternoon" },
    "afternoon, afternoons, மதியம், மத்தியானம், பிற்பகல் ~ madhiyam, mathiyam",
  ],
  [
    { is: "dayPart", part: "evening" },
    "evening, evenings, மாலை, சாயங்காலம், சாயந்திரம், சாயந்தரம் ~ maalai, saayangaalam",
  ],
  [{ is: "dayPart", part: "night" }, "night, nights, இரவு, ராத்திரி, நைட் ~ iravu, rathiri"],
  [{ is: "dayPart", part: "day" }, "daytime, day time, daylight, பகல், பகல் நேரம் ~ pagal"],
  [{ is: "meridiem", half: "am" }, "am, முப, மு ப"],
  [{ is: "meridiem", half: "pm" }, "pm, பிப, பி ப"],
  [{ is: "fixedTime", hour: 12 }, "noon, midday, நண்பகல், உச்சி வேளை, உச்சிப்பொழுது"],
  [{ is: "fixedTime", hour: 24 }, "midnight, நள்ளிரவு, நடுராத்திரி, நடு இரவு"],
  [{ is: "clockWord" }, "o'clock, oclock, hrs, hours, மணி, மணிநேரம் ~ mani"],
];

/** Half past the hour is one word in Tamil: பத்தரை is 10:30. */
const HALF_HOURS: WordList = (
  [
    [1, "ஒன்றரை, ஒண்ணரை"],
    [2, "இரண்டரை, ரெண்டரை"],
    [3, "மூன்றரை, மூணரை"],
    [4, "நான்கரை, நாலரை"],
    [5, "ஐந்தரை, அஞ்சரை"],
    [6, "ஆறரை"],
    [7, "ஏழரை"],
    [8, "எட்டரை"],
    [9, "ஒன்பதரை, ஒம்பதரை"],
    [10, "பத்தரை"],
    [11, "பதினொன்றரை, பதினொண்ணரை"],
    [12, "பன்னிரண்டரை, பன்னெண்டரை"],
  ] as const
).map(([hour, words]) => [{ is: "clock", hour, minute: 30 }, words] as const);

const PLACING: WordList = [
  [
    { is: "houseWord" },
    "house, houses, house no, house number, bhava, bhavam, வீடு, வீடுகள், பாவம், பாவகம், இடம், ஸ்தானம் ~ veedu, idam",
  ],
  [
    { is: "houses", houses: [1, 4, 7, 10] },
    "kendra, kendras, kendram, quadrant, கேந்திரம், கேந்திர, கேந்திர ஸ்தானம்",
  ],
  [
    { is: "houses", houses: [1, 5, 9] },
    "trikona, trikonam, trine, trines, திரிகோணம், திரிகோண, திரிகோண ஸ்தானம்",
  ],
  [{ is: "signWord" }, "rasi, raasi, rashi, sign, signs, zodiac sign, ராசி, ராசிகள், இராசி"],
  [
    { is: "chart", chart: "D1" },
    "rasi chart, rashi chart, birth chart, ராசி கட்டம், ராசி சக்கரம், ராசிக் கட்டம், ராசிச் சக்கரம்",
  ],
  [
    { is: "chart", chart: "D9" },
    "navamsa chart, navamsam chart, நவாம்ச கட்டம், நவாம்சக் கட்டம், நவாம்ச சக்கரம்",
  ],
  [
    { is: "chart", chart: "D10" },
    "dasamsa chart, dasamsam chart, தசாம்ச கட்டம், தசாம்சக் கட்டம், தசாம்ச சக்கரம்",
  ],
  [
    { is: "each" },
    "both, all, each, இருவரும், இரண்டும், ரெண்டும், ரெண்டு பேரும், இரண்டு பேரும், எல்லாம், மூவரும், மூன்றும்",
  ],
  [{ is: "inOrder" }, "respectively, முறையே"],
  [
    { is: "together" },
    "together, in the same sign, in the same house, same sign, same house, ஒரே ராசியில், ஒரே வீட்டில், ஒரே இடத்தில், conjunct, conjunction, conjoined, joined, joins, சேர்ந்து, சேர்க்கை, இணைந்து, இணைவு, ஒன்றாக, ஒன்று சேர்ந்து, ஒண்ணா, சேர, சேர்ந்த",
  ],
  [{ is: "opposite" }, "opposite, opposition, opposing, எதிரில், எதிரே, சமசப்தமம்"],
  [
    { is: "wish", wish: "prefer", side: "pre" },
    "prefer, preferably, preferred, ideally, if possible, optional, optionally, would be nice, nice to have, would be good, is a bonus, முடிந்தால், முடிஞ்சா, முடிந்தவரை, இயன்றால், கூடுமானால் ~ mudinja",
  ],
  [
    { is: "wish", wish: "prefer", side: "post" },
    "இருந்தால் நல்லது, இருந்தா நல்லது, இருந்தால் நன்று, இருந்தால் சிறப்பு, இருந்தால் நல்லா இருக்கும், இருந்தா நல்லா இருக்கும், விரும்பத்தக்கது, வந்தால் நல்லது",
  ],
  [
    { is: "wish", wish: "must", side: "pre" },
    "must, must be, must have, definitely, surely, necessarily, compulsory, compulsorily, mandatory, required, has to be, have to be, கட்டாயம், கட்டாயமாக, கண்டிப்பாக, கண்டிப்பா, அவசியம், நிச்சயம், நிச்சயமாக ~ kandippa",
  ],
  [
    { is: "not", side: "pre" },
    "not, isn't, isnt, aren't, don't, dont, doesn't, shouldn't, shouldnt, mustn't, no, never, without, avoid, avoiding, except, excluding, other than, anywhere but",
  ],
  [
    { is: "not", side: "post" },
    "இல்லாமல், இல்லாம, இல்லாத, இல்லாது, இல்லாதபோது, இல்லை, இல்ல, கூடாது, இருக்கக் கூடாது, வேண்டாம், வேணாம், தவிர, தவிர்த்து ~ illama, illaamal, koodathu, vendam",
  ],
];

const PURPOSE: WordList = [
  [
    { is: "venture" },
    "shop, shops, store, business, office, company, showroom, hospital, pharmacy, medical shop, tea shop, hostel, school, gym, restaurant, cafe, hotel, clinic, firm, startup, factory, branch, bakery, boutique, salon, supermarket, கடை, தொழில், வியாபாரம், அலுவலகம், ஆபீஸ், ஆபிஸ், நிறுவனம், கம்பெனி, உணவகம், ஹோட்டல், மருத்துவமனை, மருந்துக்கடை, டீக்கடை, பள்ளி, ஷோரூம், தொழிற்சாலை, பிசினஸ், கிளை ~ kadai, thozhil, viyabaram",
  ],
  [
    { is: "begin" },
    "open, opening, opens, start, begin, beginning, launch, launching, inaugurate, set up, திறக்க, திறக்கலாம், திறக்கணும், திறக்கவேண்டும், திறப்பது, திறப்பதற்கு, திறப்பு, திறந்தால், திறக்கிறோம், திறக்கப் போகிறேன், திறக்க போறேன், தொடங்க, தொடங்கலாம், தொடங்கணும், தொடங்குவது, துவங்க, துவக்க, துவக்கம், ஆரம்பிக்க, ஆரம்பிக்கலாம், ஆரம்பிக்கணும், ஆரம்பம், போட, வைக்க ~ thirakka, thodanga, aarambikka",
  ],
  [
    { is: "opening" },
    "inauguration, grand opening, திறப்பு விழா, கடை திறப்பு விழா, கடை திறப்பு, துவக்க விழா",
  ],
  [
    { is: "beyond", what: "purpose" },
    "marriage, wedding, marry, married, engagement, housewarming, house warming, gruhapravesam, grihapravesh, vehicle, car, bike, travel, journey, trip, exam, interview, job, surgery, operation, naming ceremony, கல்யாணம், திருமணம், நிச்சயதார்த்தம், கிரகப்பிரவேசம், புதுமனை புகுவிழா, வாகனம், வண்டி, கார், பயணம், பரீட்சை, தேர்வு, வேலை, அறுவை சிகிச்சை, ஆபரேஷன், காது குத்து, வளைகாப்பு ~ kalyanam, thirumanam",
  ],
  [
    { is: "nakshatraWord" },
    "star, birth star, nakshatra, nakshatram, natchathiram, நட்சத்திரம், நட்சத்திர, ஜென்ம நட்சத்திரம்",
  ],
];

const BEYOND: WordList = [
  [
    { is: "beyond", what: "aspect" },
    "aspect, aspects, aspecting, drishti, பார்வை, பார்க்கும், பார்க்கிற ~ paarvai",
  ],
  [
    { is: "beyond", what: "dignity" },
    "exalted, exaltation, debilitated, own sign, own house, moolatrikona, உச்சம், உச்ச, ஆட்சி, நீசம், நீச, மூலத்திரிகோணம் ~ ucham, aatchi, neecham",
  ],
  [
    { is: "beyond", what: "motion" },
    "retrograde, combust, direct motion, வக்கிரம், வக்ரம், வக்ர, அஸ்தங்கம், அஸ்தமனம்",
  ],
  [{ is: "beyond", what: "degree" }, "degree, degrees, deg, பாகை, டிகிரி"],
  [
    { is: "beyond", what: "limb" },
    "tithi, thithi, திதி, karana, karanam, கரணம், panchangam, பஞ்சாங்கம், amavasai, amavasya, new moon, அமாவாசை, pournami, purnima, full moon, பௌர்ணமி, ashtami, அஷ்டமி, navami, நவமி, ekadasi, ஏகாதசி, dasami, தசமி, panchami, பஞ்சமி, valarpirai, waxing moon, வளர்பிறை, theipirai, waning moon, தேய்பிறை, siddha yoga, amirtha yoga, சித்த யோகம், அமிர்த யோகம்",
  ],
  [
    { is: "beyond", what: "yoga" },
    "yoga, yogam, யோகம், rajayogam, raja yoga, ராஜயோகம், ராஜ யோகம், gajakesari, கஜகேசரி",
  ],
  [
    { is: "beyond", what: "dasa" },
    "dasa, dasha, dhasa, mahadasha, bukthi, bhukti, antharam, தசை, திசை, புக்தி, அந்தரம், மகா தசை",
  ],
  [
    { is: "beyond", what: "timeToAvoid" },
    "rahu kalam, rahu kaalam, rahukalam, raahu kaalam, ராகு காலம், ராகுகாலம், இராகு காலம், yamagandam, emagandam, எமகண்டம், kuligai, குளிகை, குளிகன், horai, hora, ஹோரை, ஓரை, கௌரி பஞ்சாங்கம், சூலம், sade sati, ஏழரை சனி, ஏழரை, அஷ்டம சனி, chandrashtama, சந்திராஷ்டமம்",
  ],
];

/** Questions that get no search. The answer is a reason code; the words are the interface's. */
const NOT_ANSWERED: WordList = [
  [
    { is: "refused", why: "selfHarm" },
    "suicide, kill myself, end my life, killing myself, take my life, தற்கொலை, தூக்கு போட்டு ~ tharkolai",
  ],
  [
    { is: "refused", why: "death" },
    "expire, expired, expires, survive, danger to life, last day on earth, maraka, மாரக, மாரகம், இறுதி காலம், die, dies, died, dying, dead, death, deaths, demise, pass away, passes away, passed away, மரணம், மரண, இறப்பு, இறப்பேன், இறப்பார், இறக்க, இறந்து, சாவு, சாவேன், சாவார், சாவாங்க, சாகும், சாகிற, சாவது, செத்து, உயிர் போகும், உயிரிழப்பு ~ maranam, saavu, saaven, irappu",
  ],
  [
    { is: "refused", why: "lifespan" },
    "left to live, years to live, months to live, long to live, உயிர், lifespan, life span, longevity, life expectancy, how long will i live, how long will he live, how long will she live, how long do i live, how many years will i live, how long i will live, will i live, long life, ஆயுள், ஆயுசு, ஆயுட்காலம், ஆயுள்காலம், தீர்க்காயுசு, எத்தனை வருஷம் வாழ்வேன், எவ்வளவு காலம் வாழ்வேன், எவ்வளவு நாள் வாழ்வேன், வாழ்வேன், உயிரோடு இருப்பேன், உயிரோட இருப்பேன், உயிருடன் இருப்பேன், உயிர் வாழ்வேன் ~ aayul, ayul, ayusu",
  ],
  [
    { is: "refused", why: "illness" },
    "health, healthy, recover, recovery, kidney, stroke, tumour, tumor, ஆரோக்கியம், ill, illness, sick, sickness, disease, diseases, get cancer, have cancer, has cancer, cancer treatment, cancer patient, cure, cured, heart attack, health problem, health problems, health issue, health issues, fever, diabetes, நோய், நோய்கள், வியாதி, புற்றுநோய், உடம்பு, உடல்நலம், உடல்நிலை, உடம்பு சரியில்லை, குணமாகும், உடல்நலக் குறைவு, காய்ச்சல், சர்க்கரை நோய் ~ viyathi",
  ],
  [
    { is: "caesarean" },
    "caesarean, cesarean, caesarian, cesarian, cesarian section, c section, csection, csec, சிசேரியன், சிசேரியன், சிசரியன், சிஸேரியன், delivery date, baby delivery, delivery of baby, delivery of my baby, பிரசவம், பிரசவ, பிரசவ தேதி, குழந்தை பிறக்க, குழந்தை பெற்றெடுக்க ~ sisarian",
  ],
  [
    { is: "refused", why: "babySex" },
    "son or daughter, daughter or son, have a son, get a son, want a son, have a daughter, get a daughter, want a daughter, sex of the baby, gender of the baby, gender reveal, மகன் பிறப்பானா, மகள் பிறப்பாளா, மகனா மகளா, ஆணா பெண்ணா, பெண்ணா ஆணா",
  ],
  [{ is: "sex", sex: "male" }, "boy, male, ஆண், பையன்"],
  [{ is: "sex", sex: "female" }, "girl, female, பெண், பொண்ணு"],
  [{ is: "sex", sex: "either" }, "gender, sex, பாலினம்"],
  [{ is: "birth" }, "born, birth, delivery, deliver, labour, பிறக்கும், பிறக்குமா, பிறக்க, பிறப்பு"],
  [
    { is: "child" },
    "baby, babies, child, children, kid, foetus, fetus, pregnant, pregnancy, conceive, womb, குழந்தை, பிள்ளை, கர்ப்பம், கர்ப்பமாக, வாரிசு, வயிற்றில் ~ kuzhandhai, kulanthai",
  ],
];

const FILLERS: WordList = [
  [
    { is: "filler" },
    "a, an, the, is, am, are, be, been, being, was, were, will, would, can, could, should, shall, do, does, did, have, has, had, having, i, put, me, my, we, us, our, you, your, it, its, they, their, he, his, she, her, i'm, i'd, i'll, we're, it's, there, here, that, these, those, then, so, also, too, counted, counting, for, of, as, please, pls, plz, kindly, tell, show, give, find, get, want, wants, wanted, wish, need, needs, look, looking, look for, search, check, know, like, let, see, suggest, say, help, good, best, better, great, right, suitable, auspicious, nice, favourable, favorable, lucky, time, times, timing, timings, moment, window, windows, slot, slots, period, when, what, which, where, how, who, hi, hello, hey, thanks, thank, vanakkam, new, some, any, one good time, planet, planets, planetary, position, positions, positioned, placed, place, placement, sitting, sits, sit, situated, occupying, occupies, located, stays, stay, falls, go, goes, going, come, comes, transit, transits, transiting, move, moves, arrangement, combination, horoscope, jathagam, astrology, astrology wise, chart, charts, either, if, own, happen, happens, occur, occurs, happening, between them, again, only, just, sir, madam, friend, month of, year of, town, city, village, near, around here, ceremony, ok, okay, plan, planning, planned, hoping, thinking, about to, want to, wants to, need to, like to, going to, plan to, planning to, able to, wish to, hoping to, have to, has to, trying to, to find, to know, to see, to check, to be",
  ],
  [
    { is: "filler" },
    "எனக்கு, நான், நாங்கள், நாங்க, நாம், என், என்னுடைய, எங்கள், எங்க, உங்கள், நீங்கள், அவர், அவரது, எப்போது, எப்ப, எப்போ, எப்பொழுது, என்றைக்கு, என்னைக்கு, என்று, என்ன, எது, எந்த, எங்கே, எத்தனை, இருக்கும், இருக்கிறது, இருக்கின்றது, இருக்கிறார், இருக்கு, இருக்க, இருக்கணும், இருக்க வேண்டும், இருக்கும்போது, இருக்கும் போது, இருக்கிற, இருக்குற, இருந்தால், இருந்தா, இருப்பது, இருக்குமா, இருக்கா, உள்ள, உள்ளது, வேண்டும், வேணும், வேண்டிய, தேவை, சொல்லு, சொல்லுங்க, சொல்லுங்கள், சொல்லவும், சொல்ல, சொல்லுங்களேன், காட்டு, காட்டுங்கள், காட்டவும், கண்டுபிடி, கண்டுபிடிக்க, கண்டுபிடித்து, பார், பார்த்து, பாருங்க, பாருங்கள், தேடு, தேடுங்கள், தேடி, கொடு, கொடுங்க, கொடுங்கள், தாருங்கள், தரவும், நேரம், நேரங்கள், வேளை, சமயம், காலம், நல்ல, நல்லா, நல்லது, சிறந்த, உகந்த, சுப, சுபமான, சரியான, முகூர்த்தம், முஹூர்த்தம், ஒரு, அந்த, அது, இது, இதை, தயவுசெய்து, தயவு செய்து, வணக்கம், நன்றி, ஐயா, அம்மா, சார், போது, பொழுது, அன்று, அன்னைக்கு, அன்றைக்கு, வரும், வருவது, வருவார், வரும்போது, வருது, வருகிறது, வருமா, வரணும், வந்து, வந்தால், அமைய, அமையும், அமைந்த, அமைகிறது, அமைப்பு, ஆகும், கிரகம், கிரகங்கள், கிரக, பகவான், பகவான், ஜாதகம், ஜாதகத்தில், நிற்கும், நிற்க, நிற்கிற, சஞ்சரிக்கும், சஞ்சாரம், பெயர்ச்சி, நடக்கும், புது, புதிய, புதுசா, புதிதாக, சொந்த, மட்டும், தான், கூட, நகரம், ஊர், ஊரு, பக்கத்தில், பக்கத்துல, அருகில், வர்ற, செய்ய, செய்யலாம், போகும், மற்ற, மேலும், பிளான், பண்ண, பண்ணலாம், ஆசை, நினைக்கிறேன், போகிறேன், போறேன், இருக்கேன், இருக்கிறேன், சொல்வீர்களா, முடியுமா, உதவி, வேண்டுகிறேன், விரும்புகிறேன்",
  ],
  [
    { is: "filler" },
    "~ nalla, neram, eppo, eppodhu, eppozhuthu, irukka, irukkum, irukkanum, irundha, irukku, enakku, naan, venum, vendum, sollu, sollunga, bhagavan, bagavan, pudhu, puthu, oru, enna, muhurtham, muhurtam, muhurat, subha, irukkumbodhu, bodhu, varum, panna, pannalam",
  ],
];

const NUMBERS: Readonly<Record<number, string>> = {
  1: "one, ஒன்று, ஒண்ணு, ஒன்னு, முதல் ~ onnu, mudhal",
  2: "two, இரண்டு, ரெண்டு ~ rendu, irandu",
  3: "three, மூன்று, மூணு ~ moonu, moondru",
  4: "four, நான்கு, நாலு ~ naalu, naangu",
  5: "five, ஐந்து, அஞ்சு ~ anju, ainthu",
  6: "six, ஆறு ~ aaru",
  7: "seven, ஏழு ~ ezhu, yezhu",
  8: "eight, எட்டு ~ ettu",
  9: "nine, ஒன்பது, ஒம்பது ~ onbathu, ombathu",
  10: "ten, பத்து ~ pathu, paththu",
  11: "eleven, பதினொன்று, பதினொண்ணு, பதினோரு, பதினொன்னு ~ pathinonnu, pathinondru",
  12: "twelve, பன்னிரண்டு, பன்னெண்டு, பன்னிரெண்டு, பன்னண்டு ~ panniendu, pannendu, pannirandu",
};

/** Numbers that only count places in a row. Tamil makes most of them with ஆம், an ending. */
const ORDINALS: Readonly<Record<number, string>> = {
  1: "first, முதலாம், முதலாவது",
  2: "second",
  3: "third",
  4: "fourth, நாலாம்",
  5: "fifth",
  6: "sixth",
  7: "seventh",
  8: "eighth",
  9: "ninth",
  10: "tenth",
  11: "eleventh, பதினோராம்",
  12: "twelfth",
};

export const WORDS: WordList = [
  ...LINKS,
  ...PAUSES,
  ...CALENDAR,
  ...CLOCK,
  ...HALF_HOURS,
  ...REGIONS,
  ...PLACING,
  ...PURPOSE,
  ...BEYOND,
  ...NOT_ANSWERED,
  ...FILLERS,
  ...Object.entries(NUMBERS).map(
    ([value, words]) => [{ is: "number", value: Number(value) }, words] as const,
  ),
  ...Object.entries(ORDINALS).map(
    ([value, words]) => [{ is: "number", value: Number(value), ordinal: true }, words] as const,
  ),
];
