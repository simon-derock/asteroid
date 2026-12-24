import { describe, expect, it } from "vitest";
import { createEngine } from "./index.ts";
import { REAL_DATA } from "./testing/real-data.ts";

const engine = createEngine(REAL_DATA);

describe("findPlaces", () => {
  it("finds a town in either script and answers in the chosen language", async () => {
    await engine.setLanguage("en");
    const [english] = await engine.findPlaces("சென்");
    expect(english).toMatchObject({ name: "Chennai", zone: "Asia/Kolkata" });
    await engine.setLanguage("ta");
    const [tamil] = await engine.findPlaces("chenn");
    expect(tamil).toMatchObject({ id: english?.id, name: "சென்னை" });
  });

  it("L10N-001 says which names are in another language, and only those", async () => {
    await engine.setLanguage("ta");
    const places = (await Promise.all(["pudur", "mad", "lon"].map(engine.findPlaces))).flat();
    for (const { name, nameLanguage } of places) {
      expect(nameLanguage).toBe(/\p{Script=Tamil}/u.test(name) ? undefined : "en");
    }
    expect(places.some(({ nameLanguage }) => nameLanguage === "en")).toBe(true);
    await engine.setLanguage("en");
    for (const place of await engine.findPlaces("mad"))
      expect(place).not.toHaveProperty("nameLanguage");
  });

  it("gives a place that every other method takes", async () => {
    const [place] = await engine.findPlaces("Madurai");
    if (!place) throw new Error("Madurai is missing");
    expect((await engine.day(place, "2026-12-24")).calendarWeekday).toBe("Thursday");
  });

  it("asks for the file once, only when needed, and again after a failure", async () => {
    let asked = 0;
    const flaky = createEngine({
      ...REAL_DATA,
      places: async () => {
        asked += 1;
        if (asked === 1) throw new Error("no connection");
        return REAL_DATA.places();
      },
    });
    await flaky.day(
      { id: "", name: "", detail: "", latitude: 13, longitude: 80, zone: "Asia/Kolkata" },
      "2026-12-24",
    );
    expect(asked).toBe(0);
    await expect(flaky.findPlaces("che")).rejects.toThrow("no connection");
    expect((await flaky.findPlaces("che")).length).toBeGreaterThan(0);
    await flaky.findPlaces("mad");
    expect(asked).toBe(2);
  });
});
