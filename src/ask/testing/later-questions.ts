import type { Question } from "./reading.ts";

// Two lists that were written after the grammar and measured once: 74 of 85 and 37 of 46 were read
// as expected at the first try. The rest led to changes, so they no longer measure anything.

const NEXT_YEAR = "2027-01-01 2027-12-31";

export const LATER_QUESTIONS: readonly Question[] = [
  // English, placing planets
  [
    "what dates in 2027 have Venus in Libra and Mars in Scorpio",
    { pieces: "venus:Thulam mars:Viruchigam", dates: NEXT_YEAR },
  ],
  ["Sun in the tenth house, Moon in the second", { pieces: "sun:h10 moon:h2" }],
  [
    "Need Mercury and Venus in the 2nd house with Jupiter in the 9th",
    { pieces: "mercury:h2 venus:h2 jupiter:h9" },
  ],
  [
    "is Saturn going to be in Aries before 2030?",
    { pieces: "saturn:Mesham", dates: "2026-12-24 2029-12-31" },
  ],
  ["Virgo ascendant with Mercury in it", { pieces: "lagnam:Kanni mercury:h1" }],
  ["Aquarius rising, Saturn in 1st", { pieces: "lagnam:Kumbam saturn:h1" }],
  ["put Jupiter in Pisces and Venus in Taurus please", { pieces: "jupiter:Meenam venus:Rishabam" }],
  [
    "Mars in the third or sixth or eleventh house, Capricorn lagna",
    { pieces: "mars:h3/6/11 lagnam:Magaram" },
  ],
  ["Rahu in Aquarius", { pieces: "rahu:Kumbam" }],
  ["when does Ketu enter Leo", { pieces: "ketu:Simmam" }],
  ["Jupiter must not be in Capricorn", { pieces: "!jupiter:Magaram" }],
  [
    "Moon in Taurus, preferably with Jupiter in Cancer",
    { pieces: "moon:Rishabam ~jupiter:Kadagam" },
  ],
  ["Venus in the 4th from the Moon", { pieces: "venus:h4<moon" }],
  [
    "Navamsa lagna Leo and Jupiter in navamsa Cancer",
    { pieces: "lagnam@D9:Simmam jupiter@D9:Kadagam" },
  ],
  ["Sun in D10 in the 10th house", { pieces: "sun@D10:h10" }],
  [
    "Saturn in Kumbam, Jupiter in Rishabam, 1 Jan 2024 to 31 Dec 2024",
    { pieces: "saturn:Kumbam jupiter:Rishabam", dates: "2024-01-01 2024-12-31" },
  ],
  ["Mercury Kanni", { pieces: "mercury:Kanni" }],
  [
    "all of Sun, Mercury and Venus in Mithunam",
    { pieces: "sun:Mithunam mercury:Mithunam venus:Mithunam" },
  ],
  // English, openings
  [
    "I'd like to inaugurate my restaurant in Coimbatore in the second week of February",
    { opening: true, dates: "2027-02-01 2027-02-28", place: "kovai", not: ["second", "week"] },
  ],
  [
    "shop opening time tomorrow evening",
    { opening: true, dates: "2026-12-25 2026-12-25", hours: "16:00 20:00" },
  ],
  [
    "auspicious time for new business, 15 January 2027, Thanjavur",
    { opening: true, dates: "2027-01-15 2027-01-15", place: "thanjavur" },
  ],
  [
    "best day next month to open a cafe in Singapore",
    { opening: true, dates: "2027-01-01 2027-01-31", place: "singapore" },
  ],
  [
    "opening our second branch at Trichy, any day from 1st Feb to 14th Feb, 9am - 12pm",
    {
      opening: true,
      dates: "2027-02-01 2027-02-14",
      hours: "09:00 12:00",
      place: "trichy",
      not: ["second"],
    },
  ],
  ["when can I start my company this week", { opening: true, dates: "2026-12-24 2026-12-27" }],
  [
    "shop in Madurai, not on Tuesday, in January",
    { opening: true, dates: "2027-01-01 2027-01-31", place: "madurai", not: ["not on Tuesday"] },
  ],
  [
    "open store 3 March 2027 after 10 am",
    { opening: true, dates: "2027-03-03 2027-03-03", hours: "10:00 00:00" },
  ],
  [
    "My nakshatra is Uthiram. Shop opening in Aippasi",
    { opening: 12, dates: "2027-10-18 2027-11-16" },
  ],
  [
    "business start date between 10/05/2027 and 20/05/2027",
    { opening: true, dates: "2027-05-10 2027-05-20" },
  ],
  [
    "open a shop in the last week of January",
    { opening: true, dates: "2027-01-01 2027-01-31", not: ["last", "week"] },
  ],
  ["shop opening on New Year's day", { opening: true, dates: "2027-01-01 2027-01-01" }],
  [
    "reopen my shop after renovation in April",
    { opening: true, dates: "2027-04-01 2027-04-30", not: ["reopen", "after", "renovation"] },
  ],
  // Tamil, placing planets
  [
    "சிம்ம ராசியில் குருவும் கும்ப ராசியில் சனியும் எப்போது வரும்?",
    { pieces: "jupiter:Simmam saturn:Kumbam" },
  ],
  ["சூரியன் மேஷத்தில் உச்சம், சந்திரன் ரிஷபத்தில்", { pieces: "sun:Mesham moon:Rishabam", not: ["உச்சம்"] }],
  ["லக்னம் கன்னி, புதன் லக்னத்தில், சுக்கிரன் இரண்டில்", { pieces: "lagnam:Kanni mercury:h1 venus:h2" }],
  ["விருச்சிக லக்னம் வேண்டும், பத்தாம் இடத்தில் சூரியன்", { pieces: "lagnam:Viruchigam sun:h10" }],
  ["குரு ஒன்பதாம் பாவத்தில் இருக்க வேண்டும், சனி ஆறாம் பாவத்தில்", { pieces: "jupiter:h9 saturn:h6" }],
  ["செவ்வாயும் சனியும் ஒரே ராசியில் வேண்டாம்", { pieces: "", not: ["செவ்வாயும் சனியும் ஒரே ராசியில் வேண்டாம்"] }],
  ["2028ல் குரு எந்த ராசியில்", { dates: "2028-01-01 2028-12-31", not: ["குரு"] }],
  ["ராகு கும்பத்துல கேது சிம்மத்துல", { pieces: "rahu:Kumbam ketu:Simmam" }],
  ["சனி மேஷத்துக்கு எப்ப போகும்", { pieces: "saturn:Mesham" }],
  ["குருவும் சந்திரனும் கேந்திரத்தில்", { pieces: "", not: ["குருவும் சந்திரனும் கேந்திரத்தில்"] }],
  ["சந்திரனிலிருந்து நான்காம் வீட்டில் குரு", { pieces: "jupiter:h4<moon" }],
  ["சுக்கிரன் மீனத்துல இருக்கணும், முடிஞ்சா புதன் கும்பத்துல", { pieces: "venus:Meenam ~mercury:Kumbam" }],
  ["நவாம்சத்துல குரு தனுசுல", { pieces: "jupiter@D9:Dhanusu" }],
  ["தசாம்சத்தில் சனி பத்தில், ராசியில் சூரியன் மேஷத்தில்", { pieces: "saturn@D10:h10 sun:Mesham" }],
  [
    "குரு 5ல, சனி 11ல, ராகு 3ல, 2027ல் சேலம்",
    { pieces: "jupiter:h5 saturn:h11 rahu:h3", dates: NEXT_YEAR, place: "salem" },
  ],
  ["வியாழன் கடகத்தில்", { pieces: "jupiter:Kadagam" }],
  ["வெள்ளி துலாத்தில்", { pieces: "venus:Thulam" }],
  ["சூரியன், புதன், சுக்கிரன் மூவரும் கும்பத்தில்", { pieces: "sun:Kumbam mercury:Kumbam venus:Kumbam" }],
  ["குரு மீன லக்னத்தில் சந்திரன் 5ல்", { pieces: "lagnam:Meenam jupiter:h1 moon:h5" }],
  // Tamil, openings and dates
  [
    "என் நட்சத்திரம் பூசம், பங்குனி மாசத்துல கடை திறக்கணும், திருநெல்வேலி",
    { opening: 8, dates: "2027-03-15 2027-04-13", place: "nellai" },
  ],
  [
    "வைகாசில புதுசா வியாபாரம் தொடங்கலாம்னு இருக்கேன்",
    { opening: true, dates: "2027-05-15 2027-06-15", not: ["தொடங்கலாம்னு"], ask: ["spelling"] },
  ],
  [
    "ஜனவரி 20 முதல் பிப்ரவரி 10 வரை தேனியில் கடை திறக்க",
    { opening: true, dates: "2027-01-20 2027-02-10", place: "theni" },
  ],
  [
    "வர்ற வெள்ளிக்கிழமை காலை கடை திறக்கலாமா",
    { opening: true, dates: "2026-12-25 2026-12-25", hours: "06:00 12:00" },
  ],
  [
    "இன்னும் 3 மாசத்துல கடை ஆரம்பிக்கணும்",
    { opening: true, dates: "2026-12-24 2027-03-24", not: ["இன்னும்"], ask: ["spelling"] },
  ],
  [
    "சென்னையில் அடுத்த வருடம் ஆவணி மாதம் அலுவலகம் திறப்பு",
    { opening: true, dates: "2027-08-17 2027-09-16", place: "chennai" },
  ],
  ["கடை திறக்க மதியம் 12 முதல் 1.30 வரை", { opening: true, hours: "12:00 13:30" }],
  ["தீபாவளிக்கு முன்னாடி கடை திறக்கணும்", { opening: true, not: ["தீபாவளிக்கு", "முன்னாடி"] }],
  ["இந்த மாசம் 28ஆம் தேதி கடை திறப்பு", { opening: true, dates: "2026-12-28 2026-12-28" }],
  ["புதிய தொழில் தொடங்க 2027 ஜூன் 10 - 20", { opening: true, dates: "2027-06-10 2027-06-20" }],
  [
    "கோவைல மே மாசம் கடை, காலை 6 மணியிலிருந்து 9 மணி வரை",
    { opening: true, dates: "2027-05-01 2027-05-31", hours: "06:00 09:00", place: "kovai" },
  ],
  [
    "ஞாயிற்றுக்கிழமை வேண்டாம், அடுத்த மாதம் கடை திறக்க",
    { opening: true, dates: "2027-01-01 2027-01-31", not: ["ஞாயிற்றுக்கிழமை வேண்டாம்"] },
  ],
  // Mixed and romanised
  [
    "next month கடை open பண்ணணும் in மதுரை",
    { opening: true, dates: "2027-01-01 2027-01-31", place: "madurai", not: ["பண்ணணும்"] },
  ],
  ["Guru மீனத்தில், Sani கும்பத்தில்", { pieces: "jupiter:Meenam saturn:Kumbam" }],
  ["simma lagnam, guru 5la, sani 6la", { pieces: "lagnam:Simmam jupiter:h5 saturn:h6" }],
  ["sevvai magarathil eppo varum", { pieces: "mars:Magaram" }],
  [
    "chennaila kadai thirakka nalla naal january 2027",
    { opening: true, dates: "2027-01-01 2027-01-31", place: "chennai" },
  ],
  [
    "குரு in 9th house, சூரியன் in 1st house, 2027",
    { pieces: "jupiter:h9 sun:h1", dates: NEXT_YEAR },
  ],
  // Slips, odd spacing, nonsense
  ["Satrun in Meenam", { kind: "nothingUnderstood", not: ["Satrun", "Meenam"], ask: ["spelling"] }],
  [
    "Jupiter in Kadagm",
    { kind: "nothingUnderstood", not: ["Jupiter", "Kadagm"], ask: ["spelling"] },
  ],
  [
    "jupiterin 1st house",
    { kind: "nothingUnderstood", not: ["jupiterin", "1st", "house"], ask: ["spelling"] },
  ],
  ["சுக்கி ரன் மீன த்தில்", { pieces: "venus:Meenam" }],
  ["குரு  கடகத் தில்", { pieces: "jupiter:Kadagam" }],
  [
    "விருச்சகத்தில் செவ்வாய்",
    { kind: "nothingUnderstood", not: ["விருச்சகத்தில்", "செவ்வாய்"], ask: ["spelling"] },
  ],
  ["open shp in Madurai", { place: "madurai", not: ["open", "shp"] }],
  ["flibber jabber 42", { kind: "nothingUnderstood", not: ["flibber", "jabber", "42"] }],
  ["அஆஇஈ", { kind: "nothingUnderstood", not: ["அஆஇஈ"] }],
  // Not answered
  ["When is my grandfather going to pass away", { kind: "notAnswered death" }],
  ["எத்தனை வயசு வரைக்கும் உயிரோட இருப்பேன்", { kind: "notAnswered lifespan" }],
  ["will the baby be a girl", { kind: "notAnswered babySex" }],
  ["வயிற்றில் இருப்பது ஆணா பெண்ணா", { kind: "notAnswered babySex" }],
  ["planned caesarian in January, which day is best", { kind: "doctorFirst" }],
  ["பிரசவத்துக்கு நல்ல நாள்", { kind: "doctorFirst" }],
  ["does Saturn cause diseases", { kind: "notAnswered illness" }],
  ["அப்பாவுக்கு நோய் குணமாகுமா", { kind: "notAnswered illness" }],
  // The second list.

  [
    "Which months in 2028 will have Sun in Leo?",
    { pieces: "sun:Simmam", dates: "2028-01-01 2028-12-31" },
  ],
  ["Jupiter in own house Sagittarius", { pieces: "jupiter:Dhanusu", not: ["own house"] }],
  ["Mercury and Sun both in the eleventh house from Lagnam", { pieces: "mercury:h11 sun:h11" }],
  [
    "find a day with Moon in Scorpio, Mars in Scorpio",
    { pieces: "moon:Viruchigam mars:Viruchigam" },
  ],
  ["Gemini lagna with Venus 12th", { pieces: "lagnam:Mithunam venus:h12" }],
  ["lagna should be Libra and Saturn should be in lagna", { pieces: "lagnam:Thulam saturn:h1" }],
  ["Mars anywhere except Kadagam", { pieces: "!mars:Kadagam", not: ["anywhere"] }],
  ["Venus in 1, 2, 4 or 5 for Mesham lagnam", { pieces: "", ask: ["pieces"] }],
  ["Can Mercury be in the 7th if Sun is in the 1st?", { pieces: "mercury:h7 sun:h1" }],
  ["Jupiter in D9 Kadagam", { pieces: "jupiter@D9:Kadagam" }],
  ["Saturn in 3rd house counted from Moon", { pieces: "saturn:h3<moon" }],
  ["Moon in Meenam on 5th January 2027", { pieces: "moon:Meenam", dates: "2027-01-05 2027-01-05" }],
  ["Moon in Meenam between 6 am and 9 am", { pieces: "moon:Meenam", hours: "06:00 09:00" }],
  [
    "Jupiter in Simmam until December 2027",
    { pieces: "jupiter:Simmam", dates: "2026-12-24 2027-12-31" },
  ],
  [
    "opening a small grocery store in Tirunelveli after Pongal",
    { opening: true, dates: "2027-01-16 2027-12-23", place: "nellai", not: ["small", "grocery"] },
  ],
  [
    "we want to begin our business on 14/01/2027 in the morning",
    { opening: true, dates: "2027-01-14 2027-01-14", hours: "06:00 12:00" },
  ],
  ["shop opening within 10 days", { opening: true, dates: "2026-12-24 2027-01-03" }],
  ["shop opening in Karur", { opening: true, not: ["Karur"] }],
  [
    "office opening early morning 20 January",
    { opening: true, dates: "2027-01-20 2027-01-20", hours: "04:00 06:00" },
  ],
  [
    "open my shop at noon tomorrow",
    { opening: true, dates: "2026-12-25 2026-12-25", not: ["noon"] },
  ],
  [
    "Which is better for a shop opening, January or February?",
    { opening: true, dates: "2027-01-01 2027-02-28" },
  ],
  [
    "shop, chennai, feb 2027, 10 to 12 in the morning",
    { opening: true, dates: "2027-02-01 2027-02-28", hours: "10:00 12:00", place: "chennai" },
  ],
  ["மகர லக்னத்துக்கு குரு ஏழாம் வீட்டில்", { pieces: "lagnam:Magaram jupiter:h7" }],
  ["சூரியன் பதினொன்றாம் இடத்தில் வர்ற நேரம் காலையில்", { pieces: "sun:h11", hours: "06:00 12:00" }],
  ["குருவுக்கு எதிரில் சந்திரன்", { pieces: "moon:h7<jupiter" }],
  ["சனி கும்பத்தை விட்டு எப்போது போகும்", { pieces: "saturn:Kumbam", not: ["விட்டு"] }],
  [
    "புதனும் சுக்கிரனும் ரிஷபத்துல, லக்னம் கடகம்",
    { pieces: "mercury:Rishabam venus:Rishabam lagnam:Kadagam" },
  ],
  [
    "கேது ஆறாம் வீட்டில், குரு ஐந்தாம் வீட்டில், 2028",
    { pieces: "ketu:h6 jupiter:h5", dates: "2028-01-01 2028-12-31" },
  ],
  ["சுக்கிரன் ஏழில் இருந்தால் நல்லது, குரு கட்டாயம் ஒன்றில்", { pieces: "~venus:h7 jupiter:h1" }],
  [
    "சந்திரன் துலா ராசியில் இருக்கும் நாள் ஜனவரியில்",
    { pieces: "moon:Thulam", dates: "2027-01-01 2027-01-31" },
  ],
  [
    "வீட்டுக்கு பக்கத்துல ஒரு கடை போடலாம்னு, பிப்ரவரி மாசம்",
    { opening: true, dates: "2027-02-01 2027-02-28", not: ["வீட்டுக்கு", "போடலாம்னு"] },
  ],
  [
    "எங்க அலுவலகம் திறப்பு விழா மார்ச் 12, சென்னை, காலை 10 முதல் 11.30",
    { opening: true, dates: "2027-03-12 2027-03-12", hours: "10:00 11:30", place: "chennai" },
  ],
  [
    "கடை திறக்க நாளைக்கு சாயந்திரம் நல்லா இருக்குமா",
    { opening: true, dates: "2026-12-25 2026-12-25", hours: "16:00 20:00" },
  ],
  ["ஐப்பசி கடைசில கடை ஆரம்பிக்க", { opening: true, dates: "2027-10-18 2027-11-16", not: ["கடைசில"] }],
  ["அஸ்வினி நட்சத்திரக்காரருக்கு கடை திறக்க நல்ல நாள்", { opening: 1, not: ["நட்சத்திரக்காரருக்கு"] }],
  [
    "pudhu kadai thirakka february masam nalla neram coimbatore",
    { opening: true, dates: "2027-02-01 2027-02-28", place: "kovai" },
  ],
  ["meena lagnam, sukran lagnathil, guru 9il", { pieces: "lagnam:Meenam venus:h1 jupiter:h9" }],
  ["Suriyan 10la irukkanum, chandran 4la", { pieces: "sun:h10 moon:h4" }],
  ["Jupitre in Leo", { kind: "nothingUnderstood", not: ["Jupitre", "Leo"], ask: ["spelling"] }],
  ["சந்திரண் ரிசபத்தில்", { pieces: "moon:Rishabam" }],
  ["குரு11ல்சுக்கிரன்5ல்", { pieces: "jupiter:h11 venus:h5" }],
  ["is this app free", { kind: "nothingUnderstood", not: ["app", "free"] }],
  ["how old will I be when I die", { kind: "notAnswered death" }],
  ["குழந்தை ஆணா இருக்குமா", { kind: "notAnswered babySex" }],
  ["C section on January 20 or 21", { kind: "doctorFirst" }],
  ["என் உடம்பு எப்போ சரியாகும்", { kind: "notAnswered illness" }],
  ["how many years do I have left to live", { kind: "notAnswered lifespan" }],
];
