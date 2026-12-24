import { describe, expect, it } from "vitest";
import { acceptedNames } from "../present/index.ts";
import { latinSounds, latinStems, loneEnding, tamilStems } from "./endings.ts";
import { looseSounds, soundsOf, tidyTamil, wordOfSounds } from "./tamil.ts";

const everyTamilName = [
  ...Object.values(acceptedNames().pieces),
  ...Object.values(acceptedNames().signs),
  ...acceptedNames().nakshatras,
  ...acceptedNames().tamilMonths,
  ...acceptedNames().calendarMonths,
  ...acceptedNames().weekdays,
]
  .flat()
  .filter((name) => /^\p{Script=Tamil}+$/u.test(name));

describe("Tamil letters", () => {
  it("ASK-003 reads one word from every order of its letters", () => {
    expect(tidyTamil("க\u0bc6\u0bbe")).toBe("க\u0bca");
    expect(tidyTamil("க\u0bbe\u0bc6")).toBe("க\u0bca");
    expect(tidyTamil("\u0bc6க\u0bbe")).toBe("க\u0bca");
    expect(tidyTamil("\u0bc6சவ்வாய்")).toBe("செவ்வாய்");
    expect(tidyTamil("\u0bc7மஷம்")).toBe("மேஷம்");
    expect(tidyTamil("செள")).toBe("சௌ");
    expect(tidyTamil("வெள்ளி")).toBe("வெள்ளி");
    expect(tidyTamil("லக்\u200cனம்")).toBe("லக்னம்");
  });

  it("ASK-003 turns every name into sounds and back", () => {
    for (const name of everyTamilName) expect(wordOfSounds(soundsOf(name))).toBe(name);
  });

  it("ASK-003 treats spellings that sound alike as one", () => {
    const alike = [
      ["சனி", "சணி"],
      ["சுக்கிரன்", "சுக்ரன்"],
      ["லக்னம்", "லக்கினம்"],
      ["ஜனவரி", "சனவரி"],
      ["சனிக்கிழமை", "சனிகிழமை"],
    ] as const;
    for (const [one, other] of alike) {
      expect(looseSounds(soundsOf(one))).toBe(looseSounds(soundsOf(other)));
    }
  });
});

const stemOf = (typed: string, stem: string) =>
  tamilStems(soundsOf(typed)).find((one) => one.stem === soundsOf(stem))?.endings;

describe("Tamil endings", () => {
  it("ASK-003 finds the noun under written and spoken endings", () => {
    const cases = [
      ["குருவை", "குரு", ["object"]],
      ["குருவைக்", "குரு", ["object"]],
      ["குருவும்", "குரு", ["and"]],
      ["மீனத்தில்", "மீனம்", ["in"]],
      ["மீனத்துல", "மீனம்", ["in"]],
      ["மீனத்திலும்", "மீனம்", ["in", "and"]],
      ["லக்னத்துக்கு", "லக்னம்", ["to"]],
      ["லக்னத்திற்குச்", "லக்னம்", ["to"]],
      ["லக்னத்திலிருந்து", "லக்னம்", ["from"]],
      ["லக்னத்துலேர்ந்து", "லக்னம்", ["from"]],
      ["துலாத்தில்", "துலாம்", ["in"]],
      ["தனுசில்", "தனுசு", ["in"]],
      ["கன்னியில்", "கன்னி", ["in"]],
      ["மதுரையில்", "மதுரை", ["in"]],
      ["சென்னைல", "சென்னை", ["in"]],
      ["மார்ச்சில்", "மார்ச்", ["in"]],
      ["பொங்கலுக்குள்", "பொங்கல்", ["within"]],
      ["மாசத்துக்குள்ள", "மாசம்", ["within"]],
      ["ஒன்பதாம்", "ஒன்பது", ["ordinal"]],
      ["பதினொன்றில்", "பதினொன்று", ["in"]],
    ] as const;
    for (const [typed, stem, endings] of cases) {
      expect([typed, stemOf(typed, stem)]).toEqual([typed, endings]);
    }
  });

  it("ASK-003 reads an ending that stands alone after a number or a gap", () => {
    const lone = (typed: string) => loneEnding(soundsOf(tidyTamil(typed)));
    expect(lone("ல்")).toEqual(["in"]);
    expect(lone("இல்")).toEqual(["in"]);
    expect(lone("யில்")).toEqual(["in"]);
    expect(lone("த்தில்")).toEqual(["in"]);
    expect(lone("ஆம்")).toEqual(["ordinal"]);
    expect(lone("ம்")).toEqual(["ordinal"]);
    expect(lone("வை")).toEqual(["object"]);
    expect(lone("வீடு")).toBeUndefined();
  });

  it("ASK-003 reads Tamil endings in Latin letters", () => {
    const stem = (typed: string) => latinStems(typed).map((one) => one.stem);
    expect(stem("meenathil")).toContain("meenam");
    expect(stem("maduraiyil")).toContain("madurai");
    expect(stem("lagnathukku")).toContain("lagnam");
    expect(latinSounds("Sukkiran".toLowerCase())).toBe(latinSounds("shukran"));
    expect(latinSounds("mithunam")).toBe(latinSounds("midhunam"));
  });
});
