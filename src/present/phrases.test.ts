import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { sign } from "../units/angle.ts";
import { grouped, lengthParts, rarityOf } from "./numbers.ts";
import type { Placed, SquareReason } from "./phrasebook.ts";
import { phrasesIn } from "./phrases.ts";

const en = phrasesIn("en");
const ta = phrasesIn("ta");

describe("NUM-003 clock times", () => {
  it.each([
    [0, "12:00 am", "நள்ளிரவு 12:00"],
    [179, "2:59 am", "நள்ளிரவு 2:59"],
    [180, "3:00 am", "அதிகாலை 3:00"],
    [359, "5:59 am", "அதிகாலை 5:59"],
    [360, "6:00 am", "காலை 6:00"],
    [719, "11:59 am", "காலை 11:59"],
    [720, "12:00 pm", "பகல் 12:00"],
    [959, "3:59 pm", "பகல் 3:59"],
    [960, "4:00 pm", "மாலை 4:00"],
    [1139, "6:59 pm", "மாலை 6:59"],
    [1140, "7:00 pm", "இரவு 7:00"],
    [1439, "11:59 pm", "இரவு 11:59"],
  ])("minute %i reads %s and %s", (minute, english, tamil) => {
    expect(en.clock(minute)).toBe(english);
    expect(ta.clock(minute)).toBe(tamil);
  });

  it.each([en, ta])("never gives two minutes of a day the same time", (phrases) => {
    const all = Array.from({ length: 1440 }, (_, minute) => phrases.clock(minute));
    expect(new Set(all).size).toBe(1440);
  });
});

describe("dates, spans and lengths", () => {
  const date = { year: 2026, month: 12, day: 24 };

  it("writes dates in the order of each language", () => {
    expect(en.weekdayAndDate(5, en.date(date))).toBe("Thursday, 24 December 2026");
    expect(ta.weekdayAndDate(5, ta.date(date))).toBe("24 டிசம்பர் 2026, வியாழக்கிழமை");
    expect(en.tamilDate(9, 9)).toBe("Margazhi 9");
    expect(ta.tamilDate(9, 9)).toBe("மார்கழி 9");
    expect(() => en.date({ ...date, month: 13 })).toThrow(RangeError);
  });

  it("writes spans", () => {
    expect(en.until("6:58 am")).toBe("until 6:58 am");
    expect(ta.until("காலை 6:58")).toBe("காலை 6:58 வரை");
    expect(en.fromTo("5:12 am", "7:20 am")).toBe("from 5:12 am to 7:20 am");
    expect(ta.fromTo("அதிகாலை 5:12", "காலை 7:20")).toBe("அதிகாலை 5:12 முதல் காலை 7:20 வரை");
  });

  it.each([
    [0, "under a minute", "ஒரு நிமிடத்திற்குள்"],
    [1, "1 minute", "1 நிமிடம்"],
    [59, "59 minutes", "59 நிமிடம்"],
    [60, "1 hour", "1 மணி நேரம்"],
    [128, "2 hours 8 minutes", "2 மணி நேரம் 8 நிமிடம்"],
    [1439, "23 hours 59 minutes", "23 மணி நேரம் 59 நிமிடம்"],
    [1440, "1 day", "1 நாள்"],
    [1499, "1 day", "1 நாள்"],
    [4560, "3 days 4 hours", "3 நாட்கள் 4 மணி நேரம்"],
  ])("writes %i minutes as %s", (minutes, english, tamil) => {
    expect(en.length(minutes)).toBe(english);
    expect(ta.length(minutes)).toBe(tamil);
  });

  it("never says a span is longer than it is, nor short by an hour or more", async () => {
    await fc.assert(
      fc.property(fc.nat(5_000_000), (total) => {
        const { days, hours, minutes } = lengthParts(total);
        const said = days * 1440 + hours * 60 + minutes;
        expect(said).toBeLessThanOrEqual(total);
        expect(total - said).toBeLessThan(60);
      }),
    );
  });
});

describe("RULE-003 facts about the owner and the Tamil date", () => {
  it.each([
    [1, "the Moon is in the owner's own nakshatra", "உரிமையாளரின் நட்சத்திரத்திலேயே சந்திரன்"],
    [
      2,
      "the Moon is in the 2nd nakshatra counted from the owner's",
      "உரிமையாளரின் நட்சத்திரத்திலிருந்து 2-ஆம் நட்சத்திரத்தில் சந்திரன்",
    ],
    [
      13,
      "the Moon is in the 13th nakshatra counted from the owner's",
      "உரிமையாளரின் நட்சத்திரத்திலிருந்து 13-ஆம் நட்சத்திரத்தில் சந்திரன்",
    ],
    [
      22,
      "the Moon is in the 22nd nakshatra counted from the owner's",
      "உரிமையாளரின் நட்சத்திரத்திலிருந்து 22-ஆம் நட்சத்திரத்தில் சந்திரன்",
    ],
  ])("counts %i nakshatras", (count, english, tamil) => {
    expect(en.fact({ kind: "starCount", count })).toBe(english);
    expect(ta.fact({ kind: "starCount", count })).toBe(tamil);
  });

  it("counts houses from the sign of the Moon at birth", () => {
    const fact = (house: number) =>
      ({ kind: "inHouse", body: "moon", from: "birthMoon", house }) as const;
    expect(en.fact(fact(11))).toBe("the Moon is in the 11th house from the birth sign");
    expect(en.fact(fact(1))).toBe("the Moon is in the birth sign");
    expect(ta.fact(fact(11))).toBe("ஜன்ம ராசிக்கு 11-ஆம் வீட்டில் சந்திரன்");
    expect(ta.fact(fact(1))).toBe("ஜன்ம ராசியில் சந்திரன்");
  });

  it("names a Tamil date", () => {
    expect(en.fact({ kind: "tamilDate", month: 9, day: 9 })).toBe("the Tamil date is Margazhi 9");
    expect(ta.fact({ kind: "tamilDate", month: 9, day: 9 })).toBe("தமிழ்த் தேதி மார்கழி 9");
  });
});

describe("CHART-004 and VARGA-003 say how long a part of the chart holds", () => {
  it("writes the example of the spec", () => {
    expect(en.holds("lagnam", "D1", "from 5:12 am to 7:20 am")).toBe(
      "The Lagnam holds from 5:12 am to 7:20 am.",
    );
    expect(en.holds("lagnam", "D9", "from 5:58 am to 6:11 am")).toBe(
      "The D9 Lagnam holds from 5:58 am to 6:11 am.",
    );
    expect(ta.holds("lagnam", "D9", "அதிகாலை 5:58 முதல் காலை 6:11 வரை")).toBe(
      "நவாம்சக் கட்டத்தில் லக்னம் அதிகாலை 5:58 முதல் காலை 6:11 வரை மாறாது.",
    );
    expect(ta.holds("moon", "D1", "காலை 6:11 முதல்")).toBe("சந்திரனின் ராசி காலை 6:11 முதல் மாறாது.");
  });

  it("names the 2 minutes of the D60 Lagnam", () => {
    expect(en.limit({ kind: "d60Lagnam" })).toBe("The D60 Lagnam changes about every 2 minutes.");
    expect(ta.limit({ kind: "d60Lagnam" })).toBe("சஷ்டியாம்ச லக்னம் சுமார் 2 நிமிடங்களுக்கு ஒருமுறை மாறும்.");
  });
});

describe("facts read naturally in both languages", () => {
  it.each([
    [
      { kind: "inHouse", body: "jupiter", from: "moon", house: 4 },
      "Jupiter is in the 4th house from the Moon",
      "சந்திரனுக்கு 4-ஆம் வீட்டில் குரு",
    ],
    [
      { kind: "inHouse", body: "jupiter", from: "moon", house: 1 },
      "Jupiter is with the Moon",
      "சந்திரனுடன் குரு",
    ],
    [
      { kind: "inHouse", body: "moon", from: "lagnam", house: 1 },
      "the Moon is in the 1st house",
      "லக்னத்தில் சந்திரன்",
    ],
    [
      { kind: "inSign", piece: "lagnam", chart: "D1", sign: 7 },
      "the Lagnam is in Thulam",
      "துலா லக்னம்",
    ],
    [
      { kind: "inSign", piece: "mars", chart: "D9", sign: 5 },
      "Mars is in Simmam in D9",
      "நவாம்சத்தில் செவ்வாய் சிம்மத்தில்",
    ],
    [
      { kind: "together", bodies: ["sun", "moon", "mars"], chart: "D1", sign: 1 },
      "the Sun, the Moon, and Mars are together in Mesham",
      "மேஷத்தில் சூரியன், சந்திரன், செவ்வாய் சேர்க்கை",
    ],
    [
      { kind: "aspectsBody", from: "jupiter", to: "moon" },
      "Jupiter aspects the Moon",
      "சந்திரன் மீது குரு பார்வை",
    ],
    [
      { kind: "ownsHouse", body: "venus", houses: [2, 3] },
      "Venus rules the 2nd and 3rd houses",
      "2-ஆம், 3-ஆம் வீடுகளின் அதிபதி சுக்கிரன்",
    ],
    [
      { kind: "dignity", body: "jupiter", sign: 4, dignity: "exalted" },
      "Jupiter is exalted in Kadagam",
      "கடகத்தில் குரு உச்சம்",
    ],
    [
      { kind: "limb", value: { limb: "nakshatra", number: 4 } },
      "the Moon is in Rohini",
      "ரோகிணி நட்சத்திரம்",
    ],
  ] as const)("%o", (fact, english, tamil) => {
    expect(en.fact(fact)).toBe(english);
    expect(ta.fact(fact)).toBe(tamil);
  });
});

describe("SOLVE-006 suggestions", () => {
  it("doubles the consonant after an object in Tamil only before க, ச, த and ப", () => {
    const move = (to: 5 | 9 | 10) =>
      ta.suggestion([{ kind: "move", piece: "mars", chart: "D1", to }], 3);
    expect(move(5)).toBe("செவ்வாயைச் சிம்மத்திற்கு மாற்றினால் 3 நல்ல நேரங்கள் உண்டு");
    expect(move(9)).toBe("செவ்வாயைத் தனுசுக்கு மாற்றினால் 3 நல்ல நேரங்கள் உண்டு");
    expect(move(10)).toBe("செவ்வாயை மகரத்திற்கு மாற்றினால் 3 நல்ல நேரங்கள் உண்டு");
  });

  it("names two changes that are made together", () => {
    const changes = [
      { kind: "move", piece: "mars", chart: "D1", to: 5 },
      { kind: "takeOff", piece: "venus", chart: "D1" },
    ] as const;
    expect(en.suggestion(changes, 2)).toBe(
      "Move Mars to Simmam and take Venus off the board: 2 good times",
    );
    expect(ta.suggestion(changes, 2)).toBe(
      "செவ்வாயைச் சிம்மத்திற்கு மாற்றி, சுக்கிரனை எடுத்துவிட்டால் 2 நல்ல நேரங்கள் உண்டு",
    );
  });

  it("writes the examples of the spec and the contract", () => {
    expect(en.suggestion([{ kind: "move", piece: "mars", chart: "D1", to: 5 }], 3)).toBe(
      "Move Mars to Simmam: 3 good times",
    );
    expect(en.suggestion([{ kind: "takeOff", piece: "moon", chart: "D9" }], 1)).toBe(
      "Take the Moon off the board in D9: 1 good time",
    );
  });
});

describe("BOARD-003 why a square is unavailable", () => {
  const square = { body: "mercury", chart: "D1", sign: sign(5) } as const;
  const saturn = { body: "saturn", chart: "D9", sign: sign(5) } as const;
  const mars = { body: "mars", chart: "D1", sign: sign(8) } as const;

  it.each<[Placed, SquareReason, string, string]>([
    [
      square,
      { kind: "staysNear", body: "sun", degrees: 28 },
      "Mercury is never more than about 28° from the Sun.",
      "புதனுக்கும் சூரியனுக்கும் இடைப்பட்ட தொலைவு எப்போதும் சுமார் 28° வரை மட்டுமே.",
    ],
    [
      saturn,
      { kind: "linkedChart", charts: ["D1"] },
      "With Saturn where it is in D1, other squares fit in D9.",
      "ராசிக் கட்டத்தில் சனி இருக்கும் இடத்தின்படி, நவாம்சத்தில் வேறு கட்டங்கள் பொருந்தும்.",
    ],
    [
      { ...saturn, chart: "D1" },
      { kind: "notInRange", visits: [sign(12), sign(1)] },
      "On these dates Saturn is in Meenam or Mesham.",
      "இந்தத் தேதிகளில் சனி இருக்கும் ராசிகள்: மீனம், மேஷம்.",
    ],
    [
      saturn,
      { kind: "notInRange", visits: [1, 2, 3, 4, 6].map(sign) },
      "Saturn does not come to Simmam in D9 on these dates.",
      "இந்தத் தேதிகளில் நவாம்சத்தில் சனி சிம்மத்திற்கு வருவதில்லை.",
    ],
    [
      square,
      { kind: "neverWith", pieces: [mars, saturn] },
      "On these dates this square does not come together with Mars in Viruchigam or Saturn in Simmam in D9.",
      "இந்தத் தேதிகளில் இந்தக் கட்டத்துடன் சேர்ந்து அமையாதவை: விருச்சிகத்தில் செவ்வாய்; நவாம்சத்தில் சனி சிம்மத்தில்.",
    ],
  ])("%o, %o", (piece, reason, english, tamil) => {
    expect(en.whyUnavailable(piece, reason)).toBe(english);
    expect(ta.whyUnavailable(piece, reason)).toBe(tamil);
  });
});

describe("FAME-002 rarity", () => {
  it.each([
    [1, 100, "1 in 100 people in this collection", "இந்தத் தொகுப்பில் 100 பேரில் ஒருவருக்கு இது உண்டு"],
    [3, 411, "1 in 137 people in this collection", "இந்தத் தொகுப்பில் 137 பேரில் ஒருவருக்கு இது உண்டு"],
    [
      3,
      410,
      "About 1 in 140 people in this collection",
      "இந்தத் தொகுப்பில் சுமார் 140 பேரில் ஒருவருக்கு இது உண்டு",
    ],
    [3, 10, "3 in 10 people in this collection", "இந்தத் தொகுப்பில் 10 பேரில் 3 பேருக்கு இது உண்டு"],
    [
      7,
      24,
      "About 3 in 10 people in this collection",
      "இந்தத் தொகுப்பில் சுமார் 10 பேரில் 3 பேருக்கு இது உண்டு",
    ],
    [99, 100, "Nearly everyone in this collection", "இந்தத் தொகுப்பில் கிட்டத்தட்ட அனைவருக்கும் இது உண்டு"],
    [8, 8, "Everyone in this collection", "இந்தத் தொகுப்பில் உள்ள அனைவருக்கும் இது உண்டு"],
  ])("%i of %i", (having, total, english, tamil) => {
    expect(en.rarity(rarityOf(having, total))).toBe(english);
    expect(ta.rarity(rarityOf(having, total))).toBe(tamil);
  });

  it("stays within a tenth of the true share, or one person in ten", async () => {
    const share = fc
      .integer({ min: 1, max: 100_000 })
      .chain((total) => fc.tuple(fc.integer({ min: 1, max: total }), fc.constant(total)));
    await fc.assert(
      fc.property(share, ([having, total]) => {
        const said = rarityOf(having, total);
        const difference = Math.abs(said.having / said.among - having / total);
        expect(difference).toBeLessThanOrEqual(0.0501);
        if (total / having >= 10) expect(difference).toBeLessThanOrEqual((0.1 * having) / total);
        if (said.exact) expect(said.having * total).toBe(having * said.among);
      }),
    );
  });

  it.each([
    [0, 5],
    [6, 5],
    [1.5, 5],
  ])("refuses %s of %s", (having, total) => {
    expect(() => rarityOf(having, total)).toThrow(RangeError);
  });

  it("groups digits as in India", () => {
    expect([999, 1000, 99_999, 100_000, 12_345_678].map(grouped)).toEqual([
      "999",
      "1,000",
      "99,999",
      "1,00,000",
      "1,23,45,678",
    ]);
  });
});
