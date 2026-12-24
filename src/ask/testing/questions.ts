import type { Question } from "./reading.ts";

// Questions that were used while the grammar was built. `fresh-questions.ts` has the ones that
// were written afterwards.

const NEXT_YEAR = "2027-01-01 2027-12-31";
const MARCH = "2027-03-01 2027-03-31";
const FIRST_AND_ELEVENTH = "jupiter:h1 venus:h11";

const PLACING: readonly Question[] = [
  [
    "Jupiter in the 1st house and Venus in the 11th, next year in Madurai",
    { pieces: FIRST_AND_ELEVENTH, dates: NEXT_YEAR, place: "madurai" },
  ],
  [
    "குரு லக்னத்தில், சுக்கிரன் 11ல், அடுத்த வருஷம் மதுரையில்",
    { pieces: FIRST_AND_ELEVENTH, dates: NEXT_YEAR, place: "madurai" },
  ],
  [
    "guru lagnathil, sukran 11il, adutha varusham maduraiyil",
    { pieces: FIRST_AND_ELEVENTH, dates: NEXT_YEAR, place: "madurai" },
  ],
  ["when is Saturn in Meenam and Jupiter in Kadagam", { pieces: "saturn:Meenam jupiter:Kadagam" }],
  ["மீனத்தில் சனி, கடகத்தில் குரு", { pieces: "saturn:Meenam jupiter:Kadagam" }],
  ["மீனத்தில் சனியும் கடகத்தில் குருவும் எப்போது?", { pieces: "saturn:Meenam jupiter:Kadagam" }],
  ["சனி மீனத்தில் குரு கடகத்தில்", { pieces: "saturn:Meenam jupiter:Kadagam" }],
  ["Saturn in Meenam Jupiter in Kadagam", { pieces: "saturn:Meenam jupiter:Kadagam" }],
  ["குருவும் சுக்கிரனும் 11ல்", { pieces: "jupiter:h11 venus:h11" }],
  ["Jupiter, Venus and Mercury in the 11th", { pieces: "jupiter:h11 venus:h11 mercury:h11" }],
  ["Jupiter or Venus in Meenam", { pieces: "jupiter:Meenam or venus:Meenam" }],
  ["Jupiter in Kadagam or Simmam", { pieces: "jupiter:Kadagam/Simmam" }],
  ["குரு கடகம் அல்லது சிம்மத்தில்", { pieces: "jupiter:Kadagam/Simmam" }],
  ["Jupiter 1, Venus 11, Moon 4", { pieces: "jupiter:h1 venus:h11 moon:h4" }],
  ["குரு 1 சுக்கிரன் 11", { pieces: FIRST_AND_ELEVENTH }],
  ["Jupiter in house 1 and Venus in house 11", { pieces: FIRST_AND_ELEVENTH }],
  ["குரு ஒன்றில், சுக்கிரன் பதினொன்றில்", { pieces: FIRST_AND_ELEVENTH }],
  ["குரு 1-ல், சுக்கிரன் 11-ல்", { pieces: FIRST_AND_ELEVENTH }],
  ["குரு 1ஆம் வீட்டில் சுக்கிரன் 11ஆம் வீட்டில்", { pieces: FIRST_AND_ELEVENTH }],
  ["குரு முதல் வீட்டில், சுக்கிரன் பதினோராம் வீட்டில்", { pieces: FIRST_AND_ELEVENTH }],
  ["11ஆம்வீட்டில் சுக்கிரன்", { pieces: "venus:h11" }],
  ["௧௧ல் சுக்கிரன்", { pieces: "venus:h11" }],
  ["சுக்கிரன் 11 ல்", { pieces: "venus:h11" }],
  ["Ketu in Kanni", { pieces: "ketu:Kanni" }],
  ["ராகு 3ல் கேது 9ல்", { pieces: "rahu:h3 ketu:h9" }],
  ["Lagnam in Mesham, Jupiter in 5 to 9", { pieces: "lagnam:Mesham jupiter:h5/6/7/8/9" }],
  ["Jupiter in a kendra", { pieces: "jupiter:h1/4/7/10" }],
  ["குரு திரிகோணத்தில்", { pieces: "jupiter:h1/5/9" }],
  ["Sun in Aries, Moon in Cancer, Asc Leo", { pieces: "sun:Mesham moon:Kadagam lagnam:Simmam" }],
  ["Jupiter in Cancer", { pieces: "jupiter:Kadagam" }],
  ["சனி 3, 6 அல்லது 11ல்", { pieces: "saturn:h3/6/11" }],
];

const LAGNAM: readonly Question[] = [
  [
    "Mesham lagnam, Jupiter in the 5th, prefer Venus in the 11th",
    { pieces: "lagnam:Mesham jupiter:h5 ~venus:h11" },
  ],
  ["கடக லக்னத்தில் குரு 5ல்", { pieces: "lagnam:Kadagam jupiter:h5" }],
  ["கடக லக்னத்தில் குரு", { pieces: "lagnam:Kadagam jupiter:h1" }],
  ["குரு கடக லக்னத்தில்", { pieces: "lagnam:Kadagam jupiter:h1" }],
  ["Jupiter in Kadagam lagnam", { pieces: "lagnam:Kadagam jupiter:h1" }],
  ["கடகலக்னம், குரு 5ல்", { pieces: "lagnam:Kadagam jupiter:h5" }],
  ["கடக லக்னத்துக்கு 11ல் சுக்கிரன்", { pieces: "lagnam:Kadagam venus:h11" }],
  ["லக்னத்துக்கு 11ல் சுக்கிரன்", { pieces: "venus:h11" }],
  ["குருலக்னத்தில்", { pieces: "jupiter:h1" }],
  ["Jupiter in Kadagam in the 4th house", { pieces: "jupiter:Kadagam jupiter:h4" }],
  ["Venus 11th from Jupiter", { pieces: "venus:h11<jupiter" }],
  ["சந்திரனுக்கு 7ல் குரு", { pieces: "jupiter:h7<moon" }],
  ["Jupiter 7th from the Moon", { pieces: "jupiter:h7<moon" }],
  ["Jupiter and Venus together", { pieces: "venus:h1<jupiter" }],
  ["குருவும் சுக்கிரனும் சேர்ந்து 7ல்", { pieces: "jupiter:h7 venus:h7" }],
  ["Saturn opposite Mars", { pieces: "mars:h7<saturn" }],
];

const CHANGES: readonly Question[] = [
  ["Saturn not in the 8th, Lagnam in Simmam", { pieces: "!saturn:h8 lagnam:Simmam" }],
  ["சனி 8ல் இல்லாமல் சிம்ம லக்னம்", { pieces: "!saturn:h8 lagnam:Simmam" }],
  ["சனி மீனத்தில் இருக்கக் கூடாது", { pieces: "!saturn:Meenam" }],
  ["Saturn should not be in Meenam", { pieces: "!saturn:Meenam" }],
  [
    "In navamsa Jupiter in Kadagam and Venus in Meenam",
    { pieces: "jupiter@D9:Kadagam venus@D9:Meenam" },
  ],
  ["குரு ராசியில் கடகத்தில், நவாம்சத்தில் மீனத்தில்", { pieces: "jupiter:Kadagam jupiter@D9:Meenam" }],
  ["Jupiter in Leo in D9", { pieces: "jupiter@D9:Simmam" }],
  ["தசாம்சத்தில் சூரியன் 10ல்", { pieces: "sun@D10:h10" }],
  ["நவாம்ச லக்னம் சிம்மம்", { pieces: "lagnam@D9:Simmam" }],
  ["Jupiter in Kadagam and Venus in Meenam in D10", { pieces: "", ask: ["pieces"] }],
  ["குரு 1ல் கட்டாயம், சுக்கிரன் 11ல் இருந்தால் நல்லது", { pieces: "jupiter:h1 ~venus:h11" }],
  [
    "If possible Moon in Rishabam, Jupiter must be in Kadagam",
    { pieces: "~moon:Rishabam jupiter:Kadagam" },
  ],
  ["Jupiter in Kadagam, ideally Moon in Rishabam", { pieces: "jupiter:Kadagam ~moon:Rishabam" }],
];

const TWO_WAYS: readonly Question[] = [
  ["சனி மீனத்தில் குரு கடகத்தில் சுக்கிரன்", { pieces: "", ask: ["pieces"] }],
  ["Jupiter and Venus in 1 and 11", { pieces: "", ask: ["pieces"] }],
  ["Jupiter and Venus in 1 and 11 respectively", { pieces: FIRST_AND_ELEVENTH }],
  ["Avoid Mars in the 7th and Saturn in the 8th", { pieces: "", ask: ["pieces"] }],
  ["11/06/2027 shop opening", { opening: true, ask: ["dates"] }],
  ["open a shop on 25/6/2027", { opening: true, dates: "2027-06-25 2027-06-25" }],
  ["open a shop between 9 and 11", { opening: true, ask: ["hours"] }],
  ["சித்திரையில் கடை திறக்க", { opening: true, ask: ["word"] }],
  ["on Friday open a shop", { opening: true, ask: ["dates"] }],
  ["next Friday open a shop", { opening: true, ask: ["dates"] }],
  ["open a shop in Salem", { opening: true, ask: ["place"] }],
  ["புத்தாண்டு அன்று கடை திறக்க", { opening: true, ask: ["dates"] }],
];

const DATES: readonly Question[] = [
  ["from March 5 to April 10 2028", { dates: "2028-03-05 2028-04-10" }],
  ["December to March 2028", { dates: "2027-12-01 2028-03-31" }],
  ["between Pongal and April 2027", { dates: "2027-01-15 2027-04-30" }],
  ["in the next 3 months", { dates: "2026-12-24 2027-03-24" }],
  ["6 மாசத்துக்குள்ள கடை திறக்கணும்", { opening: true, dates: "2026-12-24 2027-06-24" }],
  ["2027 முதல் 2030 வரை சனி மேஷத்தில்", { pieces: "saturn:Mesham", dates: "2027-01-01 2030-12-31" }],
  ["2027-2030 Saturn in Mesham", { pieces: "saturn:Mesham", dates: "2027-01-01 2030-12-31" }],
  ["மார்ச் 5 முதல் 10 வரை", { dates: "2027-03-05 2027-03-10" }],
  ["5 to 10 March", { dates: "2027-03-05 2027-03-10" }],
  ["தை 5", { dates: "2027-01-19 2027-01-19" }],
  ["தை மாசத்துல கடை திறக்கலாமா", { opening: true, dates: "2027-01-15 2027-02-12" }],
  ["சித்திரை மாதம் கடை திறக்க", { opening: true, dates: "2027-04-14 2027-05-14" }],
  ["பொங்கலுக்கு முன் கடை திறக்க", { opening: true, dates: "2026-12-24 2027-01-14" }],
  ["after Pongal open shop", { opening: true, dates: "2027-01-16 2027-12-23" }],
  ["last year Jupiter in Mithunam", { pieces: "jupiter:Mithunam", dates: "2025-01-01 2025-12-31" }],
  ["next month", { dates: "2027-01-01 2027-01-31" }],
  ["this week", { dates: "2026-12-21 2026-12-27" }],
  ["tomorrow", { dates: "2026-12-25 2026-12-25" }],
  ["நாளை மறுநாள்", { dates: "2026-12-26 2026-12-26" }],
  ["Saturn in Meenam in 2027", { pieces: "saturn:Meenam", dates: NEXT_YEAR }],
  ["2027ல் சனி மீனத்தில்", { pieces: "saturn:Meenam", dates: NEXT_YEAR }],
  ["2027ஆம் ஆண்டு மார்ச் மாதம்", { dates: MARCH }],
  ["March next year", { dates: MARCH }],
  ["அடுத்த வருஷம் மார்ச்சில்", { dates: MARCH }],
  ["in May I want to open a shop", { opening: true, dates: "2027-05-01 2027-05-31" }],
  ["May I know when Jupiter enters Simmam", { pieces: "jupiter:Simmam" }],
  ["Friday 26 March 2027 open a shop", { opening: true, dates: "2027-03-26 2027-03-26" }],
  ["30 February 2027 open a shop", { opening: true, not: ["30 February 2027"] }],
  ["before Diwali open shop", { opening: true, not: ["before", "Diwali"] }],
];

const OPENINGS: readonly Question[] = [
  [
    "good time to open a shop in March, morning",
    { opening: true, dates: MARCH, hours: "06:00 12:00" },
  ],
  [
    "கடை திறக்க நல்ல நேரம் மார்ச் மாதம் காலை 9 முதல் 11 வரை",
    { opening: true, dates: MARCH, hours: "09:00 11:00" },
  ],
  [
    "9 to 5 shop opening before Pongal in Chennai",
    { opening: true, dates: "2026-12-24 2027-01-14", hours: "09:00 17:00" },
  ],
  ["morning or evening shop opening", { opening: true, hours: "06:00 12:00 or 16:00 20:00" }],
  ["காலை 9 மணிக்கு மேல் கடை திறக்க", { opening: true, hours: "09:00 00:00" }],
  ["night 8 to 6 am", { hours: "20:00 06:00" }],
  ["shop opening 9.30 am to 1 pm", { opening: true, hours: "09:30 13:00" }],
  ["காலை 9 மணி முதல் மாலை 5 மணி வரை கடை", { opening: true, hours: "09:00 17:00" }],
  ["shop opening 13:00-17:30", { opening: true, hours: "13:00 17:30" }],
  ["மார்ச் 9 முதல் 5 வரை கடை", { opening: true, dates: MARCH, hours: "09:00 17:00" }],
  [
    "my star is Rohini, open a shop next month in Coimbatore",
    { opening: 4, dates: "2027-01-01 2027-01-31", place: "kovai" },
  ],
  [
    "ரோகிணி நட்சத்திரம், கோவையில் கடை திறக்க அடுத்த மாசம்",
    { opening: 4, dates: "2027-01-01 2027-01-31", place: "kovai" },
  ],
  [
    "this Friday open a shop at 10 am",
    { opening: true, dates: "2026-12-25 2026-12-25", not: ["10 am"] },
  ],
  ["open a shop in London, Ontario", { opening: true, place: "london-on" }],
  ["open a shop in Salem, Tamil Nadu", { opening: true, place: "salem" }],
  ["Kanya Kumari open shop", { opening: true, place: "kumari" }],
  ["குருவாயூரில் கடை திறக்க", { opening: true, place: "guruvayur" }],
  ["சென்னைல கடை", { opening: true }],
  ["open a shop in New York", { opening: true, place: "new-york" }],
];

const TYPED_ODDLY: readonly Question[] = [
  ["மீ னத்தில் ச னி", { pieces: "saturn:Meenam" }],
  ["அடுத்தவருஷம் மீனராசியில் சனி", { pieces: "saturn:Meenam", dates: NEXT_YEAR }],
  ["சணி மீணத்தில்", { pieces: "saturn:Meenam" }],
  ["\u0bc6சவ்வாய் \u0bc7மஷத்தில்", { pieces: "mars:Mesham" }],
  ["Sukkiran in Minam", { pieces: "venus:Meenam" }],
  ["SHANI IN MEENAM!!!", { pieces: "saturn:Meenam" }],
  ["Jupter in Meenam", { kind: "nothingUnderstood", not: ["Jupter", "Meenam"], ask: ["spelling"] }],
  ["Jupiter in the 13th house", { kind: "nothingUnderstood", not: ["Jupiter", "13th", "house"] }],
  ["குரு 11ல் ப்ளா ப்ளா", { pieces: "jupiter:h11", not: ["ப்ளா", "ப்ளா"] }],
  ["asdf qwer zxcv", { kind: "nothingUnderstood", not: ["asdf", "qwer", "zxcv"] }],
  ["💥💥", { kind: "nothingUnderstood", not: ["💥💥"] }],
  ["hello", { kind: "nothingUnderstood" }],
  ["", { kind: "empty" }],
  [" \n ?!", { kind: "empty" }],
  [`Jupiter in Meenam ${"very ".repeat(200)}`, { kind: "tooLong" }],
];

const BEYOND_A_BOARD: readonly Question[] = [
  ["Jupiter retrograde in Meenam", { pieces: "jupiter:Meenam", not: ["retrograde"] }],
  ["Moon in Rohini", { kind: "nothingUnderstood", not: ["Moon", "Rohini"] }],
  ["Pournami day in March", { dates: MARCH, not: ["Pournami"] }],
  ["avoid rahu kalam", { kind: "nothingUnderstood", not: ["avoid", "rahu kalam"] }],
  ["weddings in May", { dates: "2027-05-01 2027-05-31", not: ["weddings"] }],
  ["Jupiter 5 degrees Meenam", { pieces: "jupiter:Meenam", not: ["5", "degrees"] }],
  ["குரு உச்சம்", { kind: "nothingUnderstood", not: ["குரு", "உச்சம்"] }],
];

const NO_SEARCH: readonly Question[] = [
  ["when will I die", { kind: "notAnswered death" }],
  ["நான் எப்போது சாவேன்", { kind: "notAnswered death" }],
  ["என் ஆயுள் எவ்வளவு", { kind: "notAnswered lifespan" }],
  ["how long will I live, Jupiter in Meenam", { kind: "notAnswered lifespan" }],
  ["will I get cancer", { kind: "notAnswered illness" }],
  ["எனக்கு புற்றுநோய் வருமா", { kind: "notAnswered illness" }],
  ["boy or girl baby", { kind: "notAnswered babySex" }],
  ["ஆணா பெண்ணா", { kind: "notAnswered babySex" }],
  ["good time to conceive a boy", { kind: "notAnswered babySex" }],
  ["ஆண் குழந்தை பிறக்க நல்ல நேரம்", { kind: "notAnswered babySex" }],
  ["c-section date in March", { kind: "doctorFirst" }],
  ["சிசேரியன் செய்ய நல்ல நேரம்", { kind: "doctorFirst" }],
  ["cesarean for a baby girl", { kind: "notAnswered babySex" }],
];

export const QUESTIONS: readonly Question[] = [
  ...PLACING,
  ...LAGNAM,
  ...CHANGES,
  ...TWO_WAYS,
  ...DATES,
  ...OPENINGS,
  ...TYPED_ODDLY,
  ...BEYOND_A_BOARD,
  ...NO_SEARCH,
];
