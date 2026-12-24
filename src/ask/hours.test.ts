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

  /** The words that are given back, and "clean" when there are none. */
  function leftOf(text: string): string {
    const asked = ask(text, CONTEXT);
    const left = "notUnderstood" in asked ? asked.notUnderstood : [];
    return left.map((one) => one.text).join(", ") || "clean";
  }

  it.each([
    ["shop until 11 am", "00:00-11:00"],
    ["shop by 11 am", "00:00-11:00"],
    ["shop from 11 am", "11:00-00:00"],
    ["shop 11 am onwards", "11:00-00:00"],
    ["shop from 11 am onwards", "11:00-00:00"],
    ["shop between 9 and 11 am", "09:00-11:00"],
    ["shop between 9 am to 11 am", "09:00-11:00"],
    ["shop 9 am until 11 am", "09:00-11:00"],
    ["shop in 9 to 11 am", "09:00-11:00"],
    ["shop in the evening 5 to 7", "17:00-19:00"],
    ["shop 9 to 11 in the night", "21:00-23:00"],
    ["shop 1 to 3 at night", "01:00-03:00"],
    ["shop 10 o'clock to 11 o'clock", "10:00-11:00 | 22:00-23:00"],
    ["shop 12 noon to 3 pm", "12:00-15:00"],
    ["shop 12 midnight to 3 am", "00:00-03:00"],
    ["shop 6 pm to midnight", "18:00-00:00"],
    ["shop 0:30 to 2:30", "00:30-02:30"],
    ["shop 13 to 15", "13:00-15:00"],
    ["shop 8 pm to 8 am", "20:00-08:00"],
    ["shop 7 am to 7 pm", "07:00-19:00"],
    ["shop in the daytime", "06:00-18:00"],
    ["shop 4 to 6 in the morning, evening", "04:00-06:00 | 16:00-20:00"],
    ["கடை காலை 11 மணிக்குள்", "00:00-11:00"],
    ["கடை காலை 11 மணி வரை", "00:00-11:00"],
    ["கடை காலை 11 மணிவரை", "00:00-11:00"],
    ["கடை காலை 11 மணிக்கு முன்", "00:00-11:00"],
    ["கடை காலை 9 மணி முதல்", "09:00-00:00"],
    ["கடை காலை 9 மணியிலிருந்து", "09:00-00:00"],
    ["கடை காலை 9 மணிக்கு பிறகு", "09:00-00:00"],
    ["கடை காலை 9 முதல் 11 மணிக்குள்", "09:00-11:00"],
    ["கடை காலை 9 மணிக்கும் 11 மணிக்கும் இடையில்", "09:00-11:00"],
    ["கடை காலை 9 மணிக்கும் மாலை 5 மணிக்கும் இடையே", "09:00-17:00"],
  ])("ASK-001 reads every word of %s", (text, hours) => {
    expect(hoursOf(text)).toBe(hours);
    expect(leftOf(text)).toBe("clean");
  });

  it.each([
    ["shop 9 to 25", "9, 25"],
    ["shop 8 pm to 9 am", "8 pm to 9 am"],
    ["shop 9th to 11th", "9th, 11th"],
    ["shop at 9 in the evening", "9 in the evening"],
    ["shop 9 am pm", "9 am, pm"],
    ["கடை 9 மணிக்கும் 11 மணிக்கும்", "9 மணிக்கும், 11 மணிக்கும்"],
  ])("ASK-004 sets no hours for %s and gives the words back", (text, left) => {
    expect(hoursOf(text)).toBe("none");
    expect(leftOf(text)).toBe(left);
  });

  it.each([
    // For each hour from 1 to 12: the hour of the day that people mean, or "-" when nobody says it.
    ["அதிகாலை", "- 2 3 4 5 6 7 - - - - -"],
    ["காலை", "- - 3 4 5 6 7 8 9 10 11 12"],
    ["மதியம்", "13 14 15 16 17 - - - - - - 12"],
    ["மாலை", "- - 15 16 17 18 19 20 21 22 - -"],
    ["இரவு", "1 2 3 4 5 18 19 20 21 22 23 0"],
    ["பகல்", "13 14 15 16 5|17 6|18 7|19 8 9 10 11 12"],
  ])("ASK-001 knows which hours people name with %s", (part, expected) => {
    const read = Array.from({ length: 12 }, (_, i) => {
      const found = hoursOf(`கடை ${part} ${i + 1} மணிக்கு மேல்`).split(" | ");
      // When the hour does not belong to the part, both stand apart, and the user is asked.
      if (found.length > 2) return "-";
      return found.map((range) => Number(range.slice(0, 2))).join("|");
    });
    expect(read.join(" ")).toBe(expected);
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
