import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { chartAt, divisionalChartAt, lagnamStay, VARGAS, vimshottari } from "../chart/index.ts";
import { loadSky, type Sky } from "../ephemeris/index.ts";
import {
  chennaiDateIfDifferent,
  daysAt,
  limbsOfDay,
  panchangamAt,
  solarDayAt,
} from "../panchangam/index.ts";
import { sign } from "../units/angle.ts";
import { interval, type UtcMs, utcMs } from "../units/instant.ts";
import { type Place, place } from "../units/place.ts";
import { chartView, dasaViews, type Hold } from "./chart-view.ts";
import type { Board, DasaView, DayView, Language, Placement, ViewChart } from "./contract.ts";
import { dayView, timeQuestion } from "./day-view.ts";
import type { RuleFinding } from "./door.ts";
import { lengthText, readingAt, spanText } from "./local-time.ts";
import { sharedView } from "./people-view.ts";
import { phrasesIn } from "./phrases.ts";
import {
  type BoardMiss,
  goodWindows,
  type JudgedWindow,
  placementText,
  squaresView,
  suggestions,
} from "./search-view.ts";
import { textProblems } from "./text-check.ts";

const sky = await realSky();
const CHENNAI = place(13.0827, 80.2707);
const HOUR = 3_600_000;
const INDIA = () => 5.5 * HOUR;
const LANGUAGES: readonly Language[] = ["ta", "en"];

async function realSky(): Promise<Sky> {
  const folder = "data/ephemeris";
  const manifest = JSON.parse(readFileSync(`${folder}/manifest.json`, "utf8"));
  const bytes = new Uint8Array(readFileSync(`${folder}/${manifest.file}`));
  const result = await loadSky(manifest, bytes, async (data) =>
    createHash("sha256").update(data).digest("hex"),
  );
  if (!result.ok) throw new Error(result.message);
  return result.sky;
}

/** Indian clock time to an instant. */
const india = (text: string): UtcMs => utcMs(Date.parse(`${text}+05:30`));

function birthDay(at: UtcMs, language: Language, where: Place = CHENNAI, clock = INDIA): DayView {
  const { tithi, nakshatra, yoga, karana } = panchangamAt(sky, where, clock, at);
  const limbs = { tithi: [tithi], nakshatra: [nakshatra], yoga: [yoga], karana: [karana] };
  const inChennai = chennaiDateIfDifferent(sky, where, clock, at);
  return dayView({ at, days: daysAt(sky, where, clock, at), limbs, inChennai }, clock, language);
}

/** Every text in a view, however deep. */
function textsIn(value: unknown, key = ""): string[] {
  if (typeof value === "string")
    return key === "kind" || key === "id" || key === "body" ? [] : [value];
  if (typeof value !== "object" || value === null) return [];
  return Object.entries(value).flatMap(([name, inner]) =>
    textsIn(inner, Array.isArray(value) ? key : name),
  );
}

describe("TIME-005 the calendar day beside the Tamil day", () => {
  it("gives the example of the spec: before sunrise it is still Wednesday, Margazhi 8", () => {
    expect(birthDay(india("2026-12-24T05:00"), "en")).toMatchObject({
      calendarDate: "24 December 2026",
      calendarWeekday: "Thursday",
      tamilWeekday: "Wednesday",
      tamilDate: "Margazhi 8",
      daysDiffer: true,
      facts: [],
    });
    expect(birthDay(india("2026-12-24T12:00"), "ta")).toMatchObject({
      calendarDate: "24 டிசம்பர் 2026",
      calendarWeekday: "வியாழக்கிழமை",
      tamilWeekday: "வியாழக்கிழமை",
      tamilDate: "மார்கழி 9",
      daysDiffer: false,
      sunrise: "காலை 6:27",
    });
  });
});

describe("PAN-006 limbs with the time they last", () => {
  it("says until when for what has begun, and from when for what comes later", () => {
    const day = solarDayAt(sky, CHENNAI, india("2026-12-24T12:00"));
    if (day.kind === "noSunrise") throw new Error("the Sun rises in Chennai every day");
    const input = {
      at: day.sunrise,
      days: daysAt(sky, CHENNAI, INDIA, day.sunrise),
      limbs: limbsOfDay(sky, CHENNAI, day),
    };
    const view = dayView(input, INDIA, "en");
    // SPEC.md section 20: Pournami ends at 06:58:14 and Thiruvathirai at 01:47:17 the next day.
    expect(view.tithi[0]).toMatchObject({ name: "Pournami", span: "until 6:58 am" });
    expect(view.tithi[1]).toMatchObject({ name: "Theipirai Prathamai" });
    expect(view.tithi[1]?.span).toMatch(/^from 6:58 am to 25 December, \d+:\d\d [ap]m$/);
    expect(view.nakshatra[0]).toMatchObject({
      name: "Thiruvathirai",
      span: "until 25 December, 1:47 am",
    });
    expect([view.yoga[0]?.name, view.karana[0]?.name]).toEqual(["Shukla", "Bava"]);
    expect(dayView(input, INDIA, "ta").nakshatra[0]).toMatchObject({
      name: "திருவாதிரை",
      span: "25 டிசம்பர், நள்ளிரவு 1:47 வரை",
    });
  });

  it("changes its words exactly when a limb begins", () => {
    const span = interval(utcMs(10 * HOUR), utcMs(12 * HOUR));
    const at = (now: number) => spanText(span, utcMs(now), () => 0, phrasesIn("en"));
    expect(at(10 * HOUR - 1)).toBe("from 10:00 am to 12:00 pm");
    expect(at(10 * HOUR)).toBe("until 12:00 pm");
    expect(at(10 * HOUR + 1)).toBe("until 12:00 pm");
  });

  it("adds the year only when it is another one", () => {
    const span = interval(india("2026-12-31T23:00"), india("2027-01-01T01:30"));
    expect(spanText(span, span.start, INDIA, phrasesIn("en"))).toBe(
      "until 1 January 2027, 1:30 am",
    );
  });
});

describe("NUM-003 a minute is what a clock shows", () => {
  it("cuts seconds off, one millisecond before, at and after the minute", () => {
    const minute = india("2026-12-24T06:27");
    const shown = [-1, 0, 1, 59_999, 60_000].map(
      (step) => readingAt(utcMs(minute + step), INDIA).minute,
    );
    expect(shown).toEqual([386, 387, 387, 387, 388]);
  });

  it("reads the date, minute and weekday of any instant as Date does", async () => {
    const at = fc.integer({ min: Date.UTC(1899, 10, 1), max: Date.UTC(2100, 1, 1) });
    await fc.assert(
      fc.property(at, fc.integer({ min: -720, max: 840 }), (instant, offset) => {
        const local = new Date(instant + offset * 60_000);
        const reading = readingAt(utcMs(instant), () => offset * 60_000);
        expect(reading).toEqual({
          date: {
            year: local.getUTCFullYear(),
            month: local.getUTCMonth() + 1,
            day: local.getUTCDate(),
          },
          minute: local.getUTCHours() * 60 + local.getUTCMinutes(),
          weekday: local.getUTCDay() + 1,
        });
      }),
    );
  });

  it("gives a length that agrees with the two times shown", () => {
    const length = (start: string, end: string) =>
      lengthText(interval(india(start), india(end)), INDIA, phrasesIn("en"));
    expect(length("2026-12-24T05:12:59", "2026-12-24T07:20:01")).toBe("2 hours 8 minutes");
    expect(length("2026-12-24T05:12:01", "2026-12-24T05:12:59")).toBe("under a minute");
  });
});

describe("limits that a day always shows", () => {
  const kinds = (view: DayView) => view.facts.map(({ id }) => id);

  it("TIME-006 names both Tamil days close to sunrise", () => {
    const [fact] = birthDay(india("2026-12-24T06:25"), "en").facts;
    expect(fact).toEqual({
      id: "nearSunrise",
      text: "This time is within 5 minutes of sunrise (6:27 am), so both possible Tamil days are shown: Wednesday, Margazhi 8 or Thursday, Margazhi 9.",
    });
    const after = birthDay(india("2026-12-24T06:31"), "en").facts[0];
    expect(after?.text).toBe(fact?.text);
    expect(kinds(birthDay(india("2026-12-24T06:40"), "en"))).toEqual([]);
  });

  it("TIME-007 notes that old clock records are certain only for the main city", () => {
    expect(kinds(birthDay(india("1969-12-31T12:00"), "ta"))).toEqual(["oldZoneRecords"]);
    expect(kinds(birthDay(india("1970-01-01T12:00"), "ta"))).toEqual([]);
  });

  it("PAN-008 notes a month that nearly began on another day", () => {
    const at = india("2026-12-24T12:00");
    const days = daysAt(sky, CHENNAI, INDIA, at);
    if (days.tamil.kind !== "day" || days.tamil.date.kind !== "tamilDate")
      throw new Error("no day");
    const { date } = days.tamil;
    const close = { ...date, closeStarts: [{ month: date.month, couldBegin: "earlier" as const }] };
    const limbs = { tithi: [], nakshatra: [], yoga: [], karana: [] };
    const input = { at, days: { ...days, tamil: { ...days.tamil, date: close } }, limbs };
    expect(dayView(input, INDIA, "en").facts).toEqual([
      {
        id: "monthNearSunset",
        text: "The Sun enters the new sign within a minute of sunset, so Margazhi could also begin a day earlier.",
      },
    ]);
  });

  it("PAN-011 shows the date in Chennai where the local one differs", () => {
    const NEW_YORK = place(40.7128, -74.006);
    const clock = () => -5 * HOUR;
    // The month begins in New York a day before Chennai, so the two dates differ all month.
    const differing = Array.from({ length: 12 }, (_, month) =>
      birthDay(utcMs(Date.UTC(2026, month, 25, 17)), "en", NEW_YORK, clock),
    ).filter((view) => kinds(view).includes("dateInChennai"));
    expect(differing.length).toBeGreaterThan(0);
    for (const { facts, tamilDate } of differing) {
      expect(facts[0]?.text).toMatch(/^In Chennai the Tamil date is \w+ \d+\.$/);
      expect(facts[0]?.text).not.toContain(` ${tamilDate}.`);
    }
  });

  it("says plainly where the Sun does not rise", () => {
    const view = birthDay(utcMs(Date.UTC(2026, 11, 24, 12)), "en", place(78.2, 15.6), () => HOUR);
    expect(view).toMatchObject({ tamilDate: "", tamilWeekday: "", sunrise: "", sunset: "" });
    expect(view.facts[0]?.id).toBe("noSunrise");
  });
});

describe("TIME-002 a time that a clock change repeated or skipped", () => {
  it("asks, and names its answers as InstantMatch does", () => {
    expect(timeQuestion("repeated", 90, "en")).toEqual({
      kind: "timeQuestion",
      text: "Clocks were moved back on this date, so 1:30 am came twice. Which one is it?",
      choices: [
        { id: "first", label: "The first 1:30 am, before clocks were moved back" },
        { id: "second", label: "The second 1:30 am, after clocks were moved back" },
      ],
    });
    const { choices } = timeQuestion("skipped", 150, "ta");
    expect(choices.map(({ id }) => id)).toEqual(["withOldOffset", "withNewOffset"]);
  });
});

function chartOf(at: UtcMs, language: Language, where = CHENNAI, findings: RuleFinding[] = []) {
  const charts = Object.fromEntries(
    VARGAS.filter((varga) => varga !== "D1").map((varga) => [
      varga,
      divisionalChartAt(sky, where, varga, at),
    ]),
  ) as Record<Exclude<ViewChart, "D1">, ReturnType<typeof divisionalChartAt>>;
  const holds = (["D1", "D9"] as const).flatMap((chart): Hold[] => {
    const rising = lagnamStay(sky, where, chart, at);
    return rising.kind === "rising" ? [{ piece: "lagnam", chart, stay: rising.stay }] : [];
  });
  const day = birthDay(at, language, where);
  const rasi = chartAt(sky, where, at);
  const dasa = vimshottari(sky, at);
  return chartView({ at, day, rasi, charts, holds, dasa, now: at, findings }, INDIA, language);
}

describe("the chart", () => {
  const at = india("2026-12-24T12:00");
  const view = chartOf(at, "en");

  it("CHART-003 gives each planet its sign, degree, nakshatra and pada", () => {
    const real = chartAt(sky, CHENNAI, at);
    const moon = view.charts.D1.find(({ body }) => body === "moon");
    expect(view.charts.D1).toHaveLength(10);
    expect(moon).toMatchObject({ name: "Moon", shortName: "Mo", sign: real.bodies.moon.sign });
    expect(moon?.nakshatra).toBe(`Thiruvathirai, pada ${real.bodies.moon.pada}`);
    expect(moon?.starLord).toBe("Rahu");
    const [, degrees = "", minutes = ""] = /^(\d+)°(\d\d)′$/.exec(moon?.degree ?? "") ?? [];
    const shown = (Number(degrees) * 60 + Number(minutes)) * 60_000;
    expect(real.bodies.moon.intoSign - shown).toBeGreaterThanOrEqual(0);
    expect(real.bodies.moon.intoSign - shown).toBeLessThan(60_000);
  });

  it("VARGA-001 fills all 16 charts, without degrees in the divided ones", () => {
    expect(Object.keys(view.charts).sort()).toEqual([...VARGAS].sort());
    for (const varga of VARGAS) expect(view.charts[varga]).toHaveLength(10);
    expect(
      view.charts.D9.every(
        ({ degree, nakshatra, starLord }) => degree + nakshatra + starLord === "",
      ),
    ).toBe(true);
  });

  it("CHART-004 says how long the Lagnam holds", () => {
    expect(view.holds.map(({ id }) => id)).toEqual(["holds.D1.lagnam", "holds.D9.lagnam"]);
    expect(view.holds[0]?.text).toMatch(
      /^The Lagnam holds from \d+:\d\d [ap]m to \d+:\d\d [ap]m\.$/,
    );
    expect(view.holds[1]?.text).toMatch(
      /^The D9 Lagnam holds from \d+:\d\d [ap]m to \d+:\d\d [ap]m\.$/,
    );
  });

  it("VARGA-003 and CHART-005 always note how fast D60 and the dasa dates move", () => {
    expect(view.facts.map(({ text }) => text)).toEqual([
      "The D60 Lagnam changes about every 2 minutes.",
      "One minute of birth time can move these dates by up to 6 days.",
    ]);
  });

  it("says so where there is no Lagnam", () => {
    const north = chartOf(at, "en", place(78.2, 15.6));
    expect(north.charts.D1.map(({ body }) => body)).not.toContain("lagnam");
    expect(north.facts[0]?.id).toBe("noLagnam");
  });

  it("POS-001 keeps a weakness inside, also when it holds", () => {
    const weak: RuleFinding = {
      kind: "rule",
      id: "weak",
      name: { ta: "மறை", en: "Hidden" },
      source: { text: "Brihat Jataka", verse: "1.1" },
      status: "approved",
      effect: "weakens",
      trace: {
        condition: { kind: "clearOfSun", body: "venus" },
        values: { kind: "clearOfSun", limit: 1 },
        holds: true,
        of: [],
      },
    };
    expect(chartOf(at, "en", CHENNAI, [weak])).toEqual(view);
  });

  it.each(LANGUAGES)("L10N-001 and POS-007 hold for every text of a chart in %s", (language) => {
    const texts = textsIn(chartOf(at, language));
    expect(texts.length).toBeGreaterThan(1000);
    expect(texts.filter((text) => textProblems(text, language).length > 0)).toEqual([]);
  });
});

describe("CHART-005 dasa periods", () => {
  const birth = india("1990-05-01T10:00");
  const cycle = vimshottari(sky, birth);
  const now = india("2026-12-24T12:00");
  const views = dasaViews(cycle, now, INDIA, "en");
  const running = (periods: readonly DasaView[]) => periods.filter(({ current }) => current);

  it("marks exactly one running period at each of the four levels", () => {
    let level = views;
    for (const depth of [1, 2, 3, 4]) {
      expect(level).toHaveLength(9);
      const [current, ...others] = running(level);
      expect(others).toEqual([]);
      expect(current?.level).toBe(depth);
      level = current?.parts ?? [];
    }
    expect(level).toEqual([]);
  });

  it("marks nothing before birth", () => {
    const early = dasaViews(cycle, utcMs(birth - 1), INDIA, "en");
    expect(running(early.flatMap((dasa) => [dasa, ...dasa.parts]))).toEqual([]);
  });

  it("opens the fourth level only inside the running bukthi", () => {
    const antharams = views.flatMap((dasa) =>
      dasa.parts.flatMap((bukthi) => bukthi.parts.map((part) => ({ bukthi, part }))),
    );
    expect(antharams).toHaveLength(729);
    for (const { bukthi, part } of antharams) {
      const inside = bukthi.current;
      expect(part.parts).toHaveLength(inside ? 9 : 0);
    }
  });
});

describe("POS-008 the app shows the good windows only", () => {
  const someWindows = fc.array(
    fc.record({
      fits: fc.boolean(),
      start: fc.integer({ min: 0, max: 1e12 }),
      length: fc.integer({ min: 1, max: 1e9 }),
    }),
  );

  it("drops every window that does not fit, without a trace", async () => {
    await fc.assert(
      fc.property(someWindows, fc.constantFrom(...LANGUAGES), (list, language) => {
        const windows = list.map(({ fits, start, length }, index): JudgedWindow => {
          const span = interval(utcMs(start), utcMs(start + length));
          return { ...span, id: String(index), fits, findings: [] };
        });
        const good = windows.filter(({ fits }) => fits);
        const shown = goodWindows(windows, INDIA, language);
        expect(shown.map(({ id }) => id)).toEqual(good.map(({ id }) => id));
        expect(shown).toEqual(goodWindows(good, INDIA, language));
      }),
    );
  });

  it("SOLVE-001 writes a window with its day, start, end and length", () => {
    const window = {
      ...interval(india("2026-12-24T22:30"), india("2026-12-25T01:05")),
      id: "a",
      fits: true,
      findings: [],
    };
    expect(goodWindows([window], INDIA, "en")[0]).toMatchObject({
      date: "2026-12-24",
      day: "Thursday, 24 December 2026",
      start: "10:30 pm",
      end: "25 December, 1:05 am",
      length: "2 hours 35 minutes",
      highlights: [],
      facts: [],
    });
  });
});

describe("board texts", () => {
  it("BOARD-003 explains only a square without a match", () => {
    const blocked = { kind: "staysNear", body: "sun", degrees: 28 } as const;
    const charts = {
      D1: [
        { sign: sign(5), windows: 2, blocked },
        { sign: sign(7), windows: 0, blocked },
      ],
      D9: [{ sign: sign(1), windows: 0 }],
      D10: [],
    };
    expect(squaresView("mercury", { locked: false, charts }, "en")).toEqual({
      locked: false,
      squares: {
        D1: [
          { sign: 5, matches: 2 },
          {
            sign: 7,
            matches: 0,
            why: "Mercury is never more than about 28° from the Sun.",
          },
        ],
        D9: [{ sign: 1, matches: 0 }],
        D10: [],
      },
    });
  });

  describe("SOLVE-006 suggestions from the pieces in the way", () => {
    const placements: readonly Placement[] = [
      { body: "moon", chart: "D1", sign: 1, wish: "prefer" },
      { body: "mars", chart: "D1", sign: 2, wish: "must" },
      { body: "venus", chart: "D9", sign: 3, wish: "must" },
    ];
    const board = { placements } as Board;
    const to = (...signs: number[]) => signs.map((one) => ({ kind: "inSign", signs: [sign(one)] }));

    it("names each change with its number of times, moves first and most times first", () => {
      const misses: readonly BoardMiss[] = [
        { board: 0, relax: [0], windows: 40, changes: [{ to: to(5), windows: 3 }] },
        { board: 0, relax: [1], windows: 50, changes: [{ to: to(6), windows: 7 }] },
      ];
      expect(suggestions([board], misses, "en").map(({ text }) => text)).toEqual([
        "Move Venus to Kanni in D9: 7 good times",
        "Move Mars to Simmam: 3 good times",
        "Set Venus in D9 to prefer: 50 good times",
        "Set Mars to prefer: 40 good times",
      ]);
    });

    it("offers the changed board and leaves every other piece alone", () => {
      const changes = [{ to: to(5, 6), windows: 1 }];
      const [moved, relaxed] = suggestions(
        [board],
        [{ board: 0, relax: [0, 1], windows: 9, changes }],
        "en",
      );
      expect(moved?.text).toBe("Move Mars to Simmam and move Venus to Kanni in D9: 1 good time");
      expect(moved?.board.placements).toEqual([
        placements[0],
        { body: "mars", chart: "D1", sign: 5, wish: "must" },
        { body: "venus", chart: "D9", sign: 6, wish: "must" },
      ]);
      expect(relaxed?.board.placements.map(({ wish }) => wish)).toEqual([
        "prefer",
        "prefer",
        "prefer",
      ]);
      expect(moved?.id).not.toBe(relaxed?.id);
    });

    it("skips what is not a piece on the board", () => {
      const other: BoardMiss = { board: 0, relax: [2], windows: 9, changes: [] };
      expect(suggestions([board], [other, { ...other, board: 1, relax: [0] }], "en")).toEqual([]);
    });
  });

  it("ASK-001 repeats a placement for the user to check", () => {
    const placement = { body: "jupiter", chart: "D9", sign: 4, wish: "must" } as const;
    expect(placementText(placement, "en")).toBe("Jupiter in Kadagam in D9 (must)");
    expect(placementText(placement, "ta")).toBe("நவாம்சத்தில் குரு கடகத்தில் (கட்டாயம்)");
  });
});

describe("FAME-005 what is shared with a well-known person", () => {
  const person = {
    id: "Q1",
    name: { ta: "ஒருவர்", en: "Someone" },
    knownFor: [
      { ta: "கவிஞர்", en: "poet" },
      { ta: "நடிகர்", en: "actor" },
    ],
    born: "1901-02-03",
  };
  const source = { ta: "விக்கித்தரவு", en: "Wikidata" };
  const rarity = { have: 1, known: 100 };

  it("is stated as a fact about both charts, and nothing more", () => {
    const shared = { kind: "inSign", chart: "D1", sign: sign(4), bodies: ["jupiter"] } as const;
    const input = { person, shared, rarity, source, with: "birth" } as const;
    expect(sharedView(input, "en")).toEqual({
      id: "Q1",
      person: "Someone",
      born: "3 February 1901",
      known: "poet, actor",
      shared: "In both charts, Jupiter is in Kadagam",
      rarity: "1 in 100 people in this collection",
      source: "Wikidata",
    });
    expect(sharedView(input, "ta").shared).toBe("இரண்டு ஜாதகங்களிலும் கடகத்தில் குரு");
  });

  it("reads well for bodies together, in both D1 and D9, and for a whole board", () => {
    const say = (shared: Parameters<typeof sharedView>[0]["shared"], language: Language) =>
      sharedView({ person, shared, rarity, source, with: "board" }, language).shared;
    expect(
      say({ kind: "inSign", chart: "D9", sign: sign(10), bodies: ["sun", "mercury"] }, "en"),
    ).toBe(
      "On your board and in this person's chart, the Sun and Mercury are together in Magaram in D9",
    );
    expect(say({ kind: "inBothCharts", sign: sign(9), body: "saturn" }, "en")).toContain(
      "Saturn is in Dhanusu in both D1 and D9 (Vargottama)",
    );
    const placements = [
      { chart: "D1", body: "mars", sign: sign(1) },
      { chart: "D9", body: "venus", sign: sign(2) },
    ] as const;
    expect(say({ kind: "placements", placements }, "ta")).toBe(
      "உங்கள் பலகையிலும் இவரது ஜாதகத்திலும் மேஷத்தில் செவ்வாய்; நவாம்சத்தில் சுக்கிரன் ரிஷபத்தில்",
    );
  });
});
