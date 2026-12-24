import { describe, expect, it } from "vitest";
import { DAY, DAY_PARTS } from "./hours.ts";
import { ask, CONTEXT } from "./testing/world.ts";

function hoursOf(text: string): string {
  const asked = ask(text, CONTEXT);
  if (asked.kind !== "boards") return asked.kind;
  const choices = asked.questions.flatMap(({ options }) =>
    options.map((one) => (one.kind === "hours" ? `${one.from}-${one.to}` : one.kind)),
  );
  if (choices.length > 0) return choices.join(" | ");
  const shown = asked.boards.map(({ hours }) => (hours ? `${hours.from}-${hours.to}` : "none"));
  return [...new Set(shown)].join(" or ");
}

describe("hours in words", () => {
  it.each([
    ["shop 9 to 5", "09:00-17:00"],
    ["shop 9-5", "09:00-17:00"],
    ["shop 9 to 9", "09:00-21:00"],
    ["shop 9 to 10", "09:00-10:00 | 21:00-22:00"],
    ["shop 9 to 10 am", "09:00-10:00"],
    ["shop 9 to 10 pm", "21:00-22:00"],
    ["shop 11 to 2 pm", "11:00-14:00"],
    ["shop 11 am to 12 pm", "11:00-12:00"],
    ["shop 12 am to 1 am", "00:00-01:00"],
    ["shop 9:00 am - 12:00 noon", "09:00-12:00"],
    ["shop 09:00 to 11:00", "09:00-11:00"],
    ["shop 9.15 am to 9.45 am", "09:15-09:45"],
    ["shop 10 pm to 2 am", "22:00-02:00"],
    ["shop before noon", "00:00-12:00"],
    ["shop after 4 pm", "16:00-00:00"],
    ["shop 9 to 11 in the morning", "09:00-11:00"],
    ["shop in the morning, 9 to 11", "09:00-11:00"],
    ["shop from 9 in the morning to 5 in the evening", "09:00-17:00"],
    ["கடை காலை 9 முதல் மாலை 5 வரை", "09:00-17:00"],
    ["கடை காலை 9 மணியிலிருந்து 11 மணி வரைக்கும்", "09:00-11:00"],
    ["கடை மாலை 5 முதல் 7 வரை", "17:00-19:00"],
    ["கடை இரவு 8 முதல் காலை 6 வரை", "20:00-06:00"],
    ["கடை காலை பத்தரை மணி முதல் பன்னிரண்டு மணி வரை", "10:30-12:00"],
    ["கடை மதியம் 2 மணிக்கு மேல்", "14:00-00:00"],
    ["கடை அதிகாலை", "04:00-06:00"],
    ["shop at 10 am", "none"],
    ["Lagnam in Mesham, Jupiter in houses 5 to 9", "none"],
    ["Lagnam in Mesham, Jupiter in 5 to 9", "none"],
  ])("ASK-001 reads %s", (text, hours) => {
    expect(hoursOf(text)).toBe(hours);
  });

  it("ASK-001 covers the whole day with morning, afternoon, evening and night", () => {
    const { morning, afternoon, evening, night } = DAY_PARTS;
    expect(morning.to).toBe(afternoon.from);
    expect(afternoon.to).toBe(evening.from);
    expect(evening.to).toBe(night.from);
    const lengths = [morning, afternoon, evening, { ...night, to: night.to + DAY }].map(
      ({ from, to }) => to - from,
    );
    expect(lengths.reduce((sum, one) => sum + one, 0)).toBe(DAY - (morning.from - night.to));
    expect(DAY_PARTS.earlyMorning).toEqual({ from: night.to, to: morning.from });
  });
});
