import type { Question } from "./reading.ts";

// Written after the last change to the grammar and measured once. When the grammar changes to
// read one of these, move it to `later-questions.ts` and write a new one here.

export const FRESH: readonly Question[] = [
  ["Sun and Jupiter conjunct in Mesham", { pieces: "sun:Mesham jupiter:Mesham" }],
  [
    "any date in 2029 where Jupiter is in Libra?",
    { pieces: "jupiter:Thulam", dates: "2029-01-01 2029-12-31" },
  ],
  ["Cancer lagna, Moon and Jupiter in lagna", { pieces: "lagnam:Kadagam moon:h1 jupiter:h1" }],
  [
    "Mars in 10, Saturn in 11, lagna Mesha, year 2030",
    { pieces: "mars:h10 saturn:h11 lagnam:Mesham", dates: "2030-01-01 2030-12-31" },
  ],
  [
    "I would like Venus in the seventh but not Saturn in the first",
    { pieces: "venus:h7 !saturn:h1" },
  ],
  ["Mercury in 4th and optionally Moon in 9th", { pieces: "mercury:h4 ~moon:h9" }],
  ["Jupiter or Venus in the lagna", { pieces: "jupiter:h1 or venus:h1" }],
  ["Moon in Simmam tomorrow?", { pieces: "moon:Simmam", dates: "2026-12-25 2026-12-25" }],
  [
    "Jupiter in Kanni between 2028 and 2030",
    { pieces: "jupiter:Kanni", dates: "2028-01-01 2030-12-31" },
  ],
  ["D10 lagnam Mesham, Sun in lagnam in D10", { pieces: "lagnam@D10:Mesham sun@D10:h1" }],
  [
    "Saturn 6th, Rahu 3rd, Jupiter 9th, Theni",
    { pieces: "saturn:h6 rahu:h3 jupiter:h9", place: "theni" },
  ],
  [
    "Has Saturn ever been in Kumbam before 2023?",
    { pieces: "saturn:Kumbam", not: ["ever", "before 2023"] },
  ],
  [
    "new clothing store opening, 20 Jan 2027, Madurai, morning",
    {
      opening: true,
      dates: "2027-01-20 2027-01-20",
      place: "madurai",
      hours: "06:00 12:00",
      not: ["clothing"],
    },
  ],
  [
    "when is a lucky time to start my firm in London, Canada",
    { opening: true, place: "london-on" },
  ],
  [
    "shop opening from 10 am onwards on 5 February",
    { opening: true, dates: "2027-02-05 2027-02-05", hours: "10:00 00:00", not: ["onwards"] },
  ],
  ["open my office before March 15", { opening: true, dates: "2026-12-24 2027-03-14" }],
  ["shop opening on the 25th", { opening: true, dates: "2026-12-25 2026-12-25" }],
  [
    "I run a bakery and want a second shop, sometime in summer",
    { opening: true, not: ["run", "second", "sometime", "summer"] },
  ],
  [
    "good time for signing a contract next week",
    { dates: "2026-12-28 2027-01-03", not: ["signing", "contract"] },
  ],
  [
    "shop opening evening 5 to 7 in Cuddalore",
    { opening: true, hours: "17:00 19:00", place: "cuddalore" },
  ],
  ["குரு விருச்சிகத்தில் எந்த வருடம்", { pieces: "jupiter:Viruchigam" }],
  ["சந்திரனும் குருவும் ஒன்றாக கடகத்தில்", { pieces: "moon:Kadagam jupiter:Kadagam" }],
  ["துலா லக்னம் சனி லக்னத்தில்", { pieces: "lagnam:Thulam saturn:h1" }],
  ["புதன் மிதுனத்தில் அல்லது கன்னியில்", { pieces: "mercury:Mithunam/Kanni" }],
  ["சுக்கிரன் ஆறில் வேண்டாம், லக்னம் ரிஷபம்", { pieces: "!venus:h6 lagnam:Rishabam" }],
  ["சனி பகவான் கும்ப ராசியில் இருந்தபோது", { pieces: "saturn:Kumbam", not: ["இருந்தபோது"] }],
  ["செவ்வாய் மகரத்தில், 2027 முதல் 2029 வரை", { pieces: "mars:Magaram", dates: "2027-01-01 2029-12-31" }],
  ["நவாம்சத்தில் சுக்கிரன் மீனம், ராசியில் சுக்கிரன் ரிஷபம்", { pieces: "venus@D9:Meenam venus:Rishabam" }],
  ["குரு எட்டாம் இடத்தில் இல்லாமல் மேஷ லக்னம்", { pieces: "!jupiter:h8 lagnam:Mesham" }],
  ["லக்னத்தில் புதன் சூரியன், நாலாம் வீட்டில் சந்திரன்", { pieces: "mercury:h1 sun:h1 moon:h4" }],
  [
    "தஞ்சாவூரில் உணவகம் திறக்க ஆடி முடிந்த பிறகு நல்ல நாள்",
    { opening: true, dates: "2027-08-17 2027-12-23", place: "thanjavur" },
  ],
  ["கடை திறக்க திங்கட்கிழமை நல்லதா", { opening: true, ask: ["dates"] }],
  [
    "அடுத்த மாதம் 5ஆம் தேதி காலை 9 மணி முதல் 10 மணி வரை கடை திறக்க",
    { opening: true, dates: "2027-01-05 2027-01-05", hours: "09:00 10:00" },
  ],
  [
    "மாசி மாசம் திருச்சில கடை தொடங்க",
    { opening: true, dates: "2027-02-13 2027-03-14", place: "trichy" },
  ],
  ["சொந்தமா தொழில் ஆரம்பிக்க எப்போ நல்ல காலம்", { opening: true, not: ["சொந்தமா"] }],
  ["எனது நட்சத்திரம் சுவாதி கடை திறப்பு எப்போது", { opening: 15, not: ["எனது"] }],
  [
    "guru simmathil, sani meshathil 2028",
    { pieces: "jupiter:Simmam saturn:Mesham", dates: "2028-01-01 2028-12-31" },
  ],
  [
    "maduraila aavani masam kadai thirappu",
    { opening: true, dates: "2027-08-17 2027-09-16", place: "madurai", not: ["thirappu"] },
  ],
  ["Venas in Meenam", { kind: "nothingUnderstood", not: ["Venas", "Meenam"], ask: ["spelling"] }],
  ["சுக்ரன் ரிஷப த்தில்", { pieces: "venus:Rishabam" }],
  ["குரு மீனத்தில்சனி கும்பத்தில்", { pieces: "jupiter:Meenam saturn:Kumbam" }],
  ["blue 7 green", { kind: "nothingUnderstood", not: ["blue", "7", "green"] }],
  ["எனக்கு மரணம் எப்போது", { kind: "notAnswered death" }],
  ["we want a baby boy, which month", { kind: "notAnswered babySex" }],
  ["doctor suggested cesarean between 3 and 8 March", { kind: "doctorFirst" }],
];
