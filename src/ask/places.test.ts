import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { readPlaceData } from "../places/index.ts";
import { placeFinder } from "./places.ts";
import type { Asked } from "./result.ts";
import { FRESH } from "./testing/fresh-questions.ts";
import { LATER_QUESTIONS } from "./testing/later-questions.ts";
import { QUESTIONS } from "./testing/questions.ts";
import { shown } from "./testing/reading.ts";
import { ask, CONTEXT } from "./testing/world.ts";

// The 87,000 real places, among them many that sound like a word of a question.
const DATA = readPlaceData(JSON.parse(readFileSync("data/places/places.json", "utf8")));
const real = { ...CONTEXT, findPlaces: placeFinder(DATA, "en") };

/** Karur is only in the real data. Towns called Run and Green exist. */
const HAVE_OTHER_TOWNS = [
  "shop opening in Karur",
  "I run a bakery and want a second shop, sometime in summer",
  "blue 7 green",
];

/** The place on the board, or the choices that are offered. */
function placeOf(text: string, language: "ta" | "en" = "en"): string {
  const asked = ask(text, { ...CONTEXT, findPlaces: placeFinder(DATA, language) });
  if (!("questions" in asked)) return asked.kind;
  const choices = asked.questions.flatMap(({ about, options }) =>
    about === "place" ? options.map((one) => (one.kind === "place" ? one.place.detail : "")) : [],
  );
  if (choices.length > 0) return `? ${choices.join(" | ")}`;
  if (asked.kind !== "boards" || asked.kept.includes("place")) return "none";
  return `${asked.boards[0].place.name}, ${asked.boards[0].place.detail}`;
}

describe("places in a question, with the real place data", () => {
  it.each([
    ["shop in Madurai", "Madurai, Madurai, Tamil Nadu, India"],
    ["shop in Karur", "Karur, Karur, Tamil Nadu, India"],
    ["கடை மதுரையில", "Madurai, Madurai, Tamil Nadu, India"],
    ["கடை சேலம்", "Salem, Salem, Tamil Nadu, India"],
    ["கடை புதுக்கோட்டையில்", "Pudukkottai, Pudukkottai, Tamil Nadu, India"],
    ["கடை கும்பகோணத்தில்", "Kumbakonam, Thanjavur, Tamil Nadu, India"],
    ["shop in New York", "New York, New York, United States"],
    ["கடை திருச்சில", "Tiruchirappalli, Tiruchirappalli, Tamil Nadu, India"],
    ["shop in Trichy", "Tiruchirappalli, Tiruchirappalli, Tamil Nadu, India"],
    ["shop in London, Ontario", "London, Ontario, Canada"],
    ["shop in Salem, Tamil Nadu", "Salem, Salem, Tamil Nadu, India"],
  ])("ASK-001 finds the town in: %s", (text, place) => {
    expect(placeOf(text)).toBe(place);
  });

  it("ASK-001 describes the town in the language of the app", () => {
    expect(placeOf("shop in Madurai", "ta")).toBe("மதுரை, மதுரை, தமிழ்நாடு, இந்தியா");
  });

  it("ASK-004 asks when a name could be a place that few would mean", () => {
    expect(placeOf("shop green")).toMatch(/^\? Ohio/);
    expect(placeOf("I run a shop")).toMatch(/^\? .*Rajasthan/);
    expect(placeOf("shop in Pudur")).toMatch(/^\? .*Tamil Nadu.*\|.*Tamil Nadu/);
  });

  it("ASK-004 reads everything but the place as with a few towns", () => {
    const withoutPlace = (asked: Asked) => {
      const { place, ask: about = [], ...rest } = { place: "", ...shown(asked) };
      return { ...rest, ask: about.filter((one) => one !== "place") };
    };
    const differ = [...QUESTIONS, ...LATER_QUESTIONS, ...FRESH].filter(
      ([text]) =>
        JSON.stringify(withoutPlace(ask(text, real))) !==
        JSON.stringify(withoutPlace(ask(text, CONTEXT))),
    );
    expect(differ.map(([text]) => text)).toEqual(HAVE_OTHER_TOWNS);
  });
});
