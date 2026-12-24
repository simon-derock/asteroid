import { askView, createAsk, type PlaceMatch } from "../../ask/index.ts";
import type {
  BirthInput,
  Board,
  BoardChart,
  ChartView,
  DasaView,
  DayView,
  Engine,
  Highlight,
  Language,
  LimbView,
  PieceView,
  PlaceChoice,
  Placement,
  SearchEvent,
  SharedView,
  SignNumber,
  Slot,
  SlotPart,
  SlotView,
  SquaresView,
  SquareView,
  Suggestion,
  TimeQuestion,
  ViewChart,
  WindowView,
} from "../../present/contract.ts";
import { acceptedNames } from "../../present/index.ts";
import type { Terms } from "../../present/terms.ts";
import { termsIn } from "../../present/terms.ts";
import { addDays, partsOf, wallClock } from "../state/dates.ts";
import { type Words, wordsIn } from "../words/index.ts";
import { fakePlaces, isWholeName, pick } from "./places.ts";
import { countSquares, prefersMet, type Span, windowsOf } from "./search.ts";
import { longitude, type Point, signIn } from "./sky.ts";

// Invented data in the shape of the contract, so the interface works before the real engine is
// connected. Nothing here is true, and nothing here is a real person. Delete the folder when
// src/app/engine.ts names the real engine.

type Both = readonly [ta: string, en: string];

const SOURCE: Both = ["முன்னோட்டத்துக்கான கற்பனை", "Invented for this preview"];
const POINTS: readonly Point[] = [
  "lagnam",
  "sun",
  "moon",
  "mars",
  "mercury",
  "jupiter",
  "venus",
  "saturn",
  "rahu",
  "ketu",
];
const VIEW_CHARTS: readonly ViewChart[] = [
  "D1",
  "D2",
  "D3",
  "D4",
  "D7",
  "D9",
  "D10",
  "D12",
  "D16",
  "D20",
  "D24",
  "D27",
  "D30",
  "D40",
  "D45",
  "D60",
];
const TITHIS: readonly Both[] = [
  ["பிரதமை", "Prathamai"],
  ["துவிதியை", "Dwithiyai"],
  ["திருதியை", "Thiruthiyai"],
  ["சதுர்த்தி", "Chathurthi"],
  ["பஞ்சமி", "Panchami"],
  ["சஷ்டி", "Sashti"],
  ["சப்தமி", "Sapthami"],
  ["அஷ்டமி", "Ashtami"],
  ["நவமி", "Navami"],
  ["தசமி", "Dasami"],
  ["ஏகாதசி", "Ekadasi"],
  ["துவாதசி", "Dwadasi"],
  ["திரயோதசி", "Thrayodasi"],
  ["சதுர்த்தசி", "Chathurdasi"],
  ["பௌர்ணமி", "Pournami"],
];
const YOGAS: readonly Both[] = [
  ["சுபம்", "Subam"],
  ["சுக்லம்", "Suklam"],
  ["சித்தி", "Siddhi"],
  ["சோபனம்", "Sobanam"],
];
const KARANAS: readonly Both[] = [
  ["பவம்", "Bavam"],
  ["பாலவம்", "Balavam"],
  ["கௌலவம்", "Kaulavam"],
  ["தைதிலம்", "Thaithilam"],
];
const TAMIL_MONTHS: readonly Both[] = [
  ["தை", "Thai"],
  ["மாசி", "Maasi"],
  ["பங்குனி", "Panguni"],
  ["சித்திரை", "Chithirai"],
  ["வைகாசி", "Vaikasi"],
  ["ஆனி", "Aani"],
  ["ஆடி", "Aadi"],
  ["ஆவணி", "Aavani"],
  ["புரட்டாசி", "Purattasi"],
  ["ஐப்பசி", "Aippasi"],
  ["கார்த்திகை", "Karthigai"],
  ["மார்கழி", "Margazhi"],
];
const PEOPLE: readonly { person: Both; known: Both; shared: Both; rarity: Both }[] = [
  {
    person: ["கவிஞர் இளவேனில் (கற்பனை)", "Ilavenil, poet (invented)"],
    known: ["நாட்டுப்புறப் பாடல்களைத் தொகுத்தவர்", "Collected folk songs"],
    shared: ["இருவருக்கும் ரோகிணியில் சந்திரன்", "The Moon in Rohini, for both of you"],
    rarity: ["இந்தத் தொகுப்பில் 27 பேரில் ஒருவர்", "1 in 27 people in this collection"],
  },
  {
    person: ["விண்ணியலாளர் நிறைமதி (கற்பனை)", "Niraimathi, astronomer (invented)"],
    known: ["வால்மீன்களை வரைபடமாக்கியவர்", "Mapped comets"],
    shared: ["இருவருக்கும் கடகத்தில் குரு", "Jupiter in Kadagam, for both of you"],
    rarity: ["இந்தத் தொகுப்பில் 12 பேரில் ஒருவர்", "1 in 12 people in this collection"],
  },
  {
    person: ["சிற்பி மாடசாமி (கற்பனை)", "Madasamy, sculptor (invented)"],
    known: ["கருங்கல் சிற்பங்களுக்காக அறியப்பட்டவர்", "Known for work in granite"],
    shared: ["இருவருக்கும் வியாழக்கிழமை", "A Thursday, for both of you"],
    rarity: ["இந்தத் தொகுப்பில் 7 பேரில் ஒருவர்", "1 in 7 people in this collection"],
  },
];

/** About when each Tamil month begins, Chithirai first. Good enough for a preview only. */
const MONTH_STARTS =
  "04-14 05-15 06-15 07-17 08-17 09-17 10-18 11-17 12-16 01-15 02-13 03-15".split(" ");
const tamilMonthStart = (month: number, year: number): string | undefined => {
  const start = MONTH_STARTS[month - 1];
  return start && `${year}-${start}`;
};

/** `pace` is the pause in milliseconds before each answer and between two results. */
export function createFakeEngine(pace = 25, now: () => number = Date.now): Engine {
  let language: Language = "en";
  const words = (): Words => wordsIn(language);
  const terms = (): Terms => termsIn(language);
  const say = (both: Both): string => pick(both, language);
  const wait = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, pace));

  const longDate = (iso: string): string => {
    const { year, month, day, weekday } = partsOf(iso);
    return words().date(
      words().weekdays[weekday] ?? "",
      day,
      words().months[month - 1] ?? "",
      year,
    );
  };
  const shortDate = (at: number, zone: string): string => {
    const { year, month, day } = partsOf(wallClock(at, zone).date);
    return words().shortDate(day, words().months[month - 1] ?? "", year);
  };
  const signName = (sign: SignNumber): string => terms().signs[sign - 1]?.name ?? "";
  const placed = (body: Point, sign: SignNumber): string =>
    language === "ta"
      ? `${signName(sign)}: ${terms().bodies[body].name}`
      : `${terms().bodies[body].name} in ${signName(sign)}`;
  const length = (span: Span): string => {
    const minutes = Math.round((span.end - span.start) / 60_000);
    const parts: readonly (readonly [number, Both])[] = [
      [Math.floor(minutes / 1440), ["நாள்", "d"]],
      [Math.floor((minutes % 1440) / 60), ["மணி", "h"]],
      [minutes % 60, ["நிமிடம்", "min"]],
    ];
    return parts
      .filter(([count]) => count > 0)
      .slice(0, 2)
      .map(([count, unit]) => `${count} ${say(unit)}`)
      .join(" ");
  };

  const windowView = (board: Board, span: Span): WindowView => {
    const { zone, longitude: east } = board.place;
    const start = wallClock(span.start, zone);
    const end = wallClock(span.end, zone);
    const middle = (span.start + span.end) / 2;
    const met = board.placements.filter(
      (p) => signIn(p.chart, longitude(p.body, middle, east)) === p.sign,
    );
    const highlights: Highlight[] = met.map((p) => ({
      id: `${p.body}-${p.chart}`,
      title: `${placed(p.body, p.sign)}, ${terms().charts[p.chart]}`,
      reason: say([
        "பலகையில் நீங்கள் வைத்த இடத்திலேயே இந்த நேரம் முழுவதும் இருக்கிறது.",
        "It stays where you put it on the board for the whole time.",
      ]),
      source: say(SOURCE),
    }));
    return {
      id: `${span.start}`,
      startUtc: span.start,
      endUtc: span.end,
      day: longDate(start.date),
      start: words().clock(start.time),
      date: start.date,
      end:
        end.date === start.date
          ? words().clock(end.time)
          : `${shortDate(span.end, zone)}, ${words().clock(end.time)}`,
      length: length(span),
      highlights,
      facts: [],
    };
  };

  const squaresOf = (board: Board, body: Placement["body"]): SquaresView => {
    const { locked, counts } = countSquares(board, body);
    const sunPlaced = board.placements.some((p) => p.body === "sun" && p.wish === "must");
    const near = body === "mercury" ? 28 : body === "venus" ? 47 : 0;
    const row = (chart: BoardChart): readonly SquareView[] =>
      terms().signs.map((_, index) => {
        const sign = (index + 1) as SignNumber;
        const matches = counts[chart][sign] ?? 0;
        if (matches > 0) return { sign, matches };
        const name = terms().bodies[body].name;
        const why =
          near && sunPlaced
            ? say([
                `${name} சூரியனிலிருந்து சுமார் ${near}°-க்குள் எப்போதும் இருக்கும்.`,
                `${name} is never more than about ${near}° from the Sun.`,
              ])
            : words().board.whyUnavailable(name, signName(sign));
        return { sign, matches, why };
      });
    return { locked, squares: { D1: row("D1"), D9: row("D9"), D10: row("D10") } };
  };

  const suggestionsFor = (board: Board): readonly Suggestion[] =>
    board.placements
      .filter((p) => p.wish === "must")
      .flatMap((p) => {
        const best = (countSquares(board, p.body).counts[p.chart] ?? [])
          .map((matches, sign) => ({ matches, sign: sign as SignNumber }))
          .filter((s) => s.matches > 0)
          .sort((a, b) => b.matches - a.matches)[0];
        if (!best) return [];
        const name = terms().bodies[p.body].name;
        const placements = board.placements.map((q) => (q === p ? { ...p, sign: best.sign } : q));
        return [
          {
            id: `${p.body}-${p.chart}-${best.sign}`,
            text: say([
              `${name}: ${signName(best.sign)}. பொருந்தும் நேரங்கள் ${best.matches}`,
              `Move ${name} to ${signName(best.sign)}: ${best.matches === 1 ? "1 time fits" : `${best.matches} times fit`}`,
            ]),
            matches: best.matches,
            board: { ...board, placements },
          },
        ];
      })
      .slice(0, 3);

  async function* search(
    boards: readonly Board[],
    signal: AbortSignal,
  ): AsyncGenerator<SearchEvent> {
    const spans = boards
      .flatMap((board) => windowsOf(board).map((span) => ({ ...span, board })))
      .sort(
        (a, b) =>
          prefersMet(b.board, (b.start + b.end) / 2) - prefersMet(a.board, (a.start + a.end) / 2) ||
          a.start - b.start,
      );
    for (const [index, span] of spans.entries()) {
      if (index < 12) await wait();
      if (signal.aborted) return;
      yield { kind: "window", window: windowView(span.board, span) };
      if (index % 10 === 9) yield { kind: "progress", done: (index + 1) / spans.length };
    }
    if (signal.aborted) return;
    const [first] = boards;
    const suggestions = spans.length || !first ? [] : suggestionsFor(first);
    yield { kind: "finished", total: spans.length, suggestions };
  }

  const dayView = (place: PlaceChoice, date: string): DayView => {
    const noon = Date.parse(`${date}T06:30:00Z`);
    const east = place.longitude;
    const sun = longitude("sun", noon, east);
    const limb = (
      degrees: (at: number) => number,
      size: number,
      name: (index: number) => string,
    ): readonly LimbView[] => {
      const dawn = noon - 6 * 3_600_000;
      const speed = (degrees(noon + 60_000) - degrees(noon) + 360) % 360;
      const from = degrees(dawn);
      const index = Math.floor(from / size);
      const span = (size / speed) * 60_000;
      const start = Math.round(dawn - ((from % size) / speed) * 60_000);
      return [0, 1, 2]
        .map((n) => ({ n, startUtc: Math.round(start + n * span) }))
        .filter(({ startUtc }) => startUtc < dawn + 86_400_000)
        .map(({ n, startUtc }) => {
          const endUtc = Math.round(startUtc + span);
          const end = wallClock(endUtc, place.zone);
          const when =
            end.date === date
              ? words().clock(end.time)
              : `${shortDate(endUtc, place.zone)}, ${words().clock(end.time)}`;
          return { name: name(index + n), span: words().birth.until(when), startUtc, endUtc };
        });
    };
    const moon = (at: number): number => longitude("moon", at, east);
    const apart = (at: number): number => (moon(at) - longitude("sun", at, east) + 360) % 360;
    const together = (at: number): number => (moon(at) + longitude("sun", at, east)) % 360;
    const nth = (list: readonly Both[], index: number): string =>
      say(list[index % list.length] ?? ["", ""]);
    const month = say(TAMIL_MONTHS[(Math.floor(sun / 30) + 3) % 12] ?? ["", ""]);
    const { weekday } = partsOf(date);
    const now = wallClock(Date.now(), place.zone);
    const early = now.date === date && now.time < "06:27";
    return {
      kind: "day",
      calendarDate: longDate(date),
      calendarWeekday: words().weekdays[weekday] ?? "",
      tamilDate: `${month} ${Math.floor(sun % 30) + (early ? 0 : 1) || 30}`,
      tamilWeekday: words().weekdays[(weekday + (early ? 6 : 0)) % 7] ?? "",
      daysDiffer: early,
      sunrise: words().clock("06:27"),
      sunset: words().clock("17:49"),
      tithi: limb(apart, 12, (i) => nth(TITHIS, i % 15)),
      nakshatra: limb(moon, 360 / 27, (i) => terms().nakshatras[i % 27] ?? ""),
      yoga: limb(together, 360 / 27, (i) => nth(YOGAS, i)),
      karana: limb(apart, 6, (i) => nth(KARANAS, i)),
      facts: [
        {
          id: "invented",
          text: say([
            "இந்தப் பக்கத்தில் உள்ள நேரங்கள் முன்னோட்டத்துக்கான கற்பனை.",
            "The times on this page are invented for the preview.",
          ]),
        },
      ],
    };
  };

  /** Looks at each minute of a slot. Slow and simple. */
  const slotView = ({ date, from, to }: Slot, board: Board): SlotView => {
    const { zone, longitude: east } = board.place;
    const noon = Date.parse(`${date}T12:00:00Z`);
    const offset =
      Date.parse(`${wallClock(noon, zone).date}T${wallClock(noon, zone).time}Z`) - noon;
    const start = Date.parse(`${date}T${from}:00Z`) - offset;
    const day = 86_400_000;
    const end = Date.parse(`${date}T${to}:00Z`) - offset + (to < from ? day : 0);
    const clock = (at: number): string => words().clock(wallClock(at, zone).time);
    const parts = (nameAt: (at: number) => string): readonly SlotPart[] => {
      const found: { name: string; from: number; to: number }[] = [];
      for (let at = start; at < end; at += 60_000) {
        const name = nameAt(at);
        const last = found.at(-1);
        if (last?.name === name) last.to = at + 60_000;
        else found.push({ name, from: at, to: at + 60_000 });
      }
      return found
        .filter(({ name }) => name !== "")
        .map((one) => ({
          name: one.name,
          span:
            one.from === start && one.to === end
              ? say(["முழு நேரமும்", "all the time"])
              : words().search.hoursText(clock(one.from), clock(one.to)),
        }));
    };
    const moon = (at: number): number => longitude("moon", at, east);
    const apart = (at: number): number => (moon(at) - longitude("sun", at, east) + 360) % 360;
    const view = dayView(board.place, date);
    return {
      day: longDate(date),
      date,
      start: clock(start),
      end: to < from ? `${shortDate(end, zone)}, ${clock(end)}` : clock(end),
      length: length({ start, end }),
      tamilDays: parts(() => `${view.tamilWeekday}, ${view.tamilDate}`),
      lagnam: parts((at) => signName(signIn("D1", longitude("lagnam", at, east)))),
      nakshatra: parts((at) => terms().nakshatras[Math.floor((moon(at) * 27) / 360)] ?? ""),
      tithi: parts((at) => say(TITHIS[Math.floor(apart(at) / 12) % 15] ?? ["", ""])),
      pieces: board.placements.flatMap(({ body, chart, sign }) =>
        parts((at) =>
          signIn(chart, longitude(body, at, east)) === sign ? placed(body, sign) : "",
        ),
      ),
      highlights: [],
      facts: [],
    };
  };

  const dasas = (birth: number, zone: string): readonly DasaView[] => {
    const lords: readonly (readonly [Point, number])[] = [
      ["ketu", 7],
      ["venus", 20],
      ["sun", 6],
      ["moon", 10],
      ["mars", 7],
      ["rahu", 18],
      ["jupiter", 16],
      ["saturn", 19],
      ["mercury", 17],
    ];
    const now = Date.now();
    const level = (depth: 1 | 2 | 3 | 4, first: number, from: number, to: number): DasaView[] => {
      let start = from;
      return lords.map((_, step) => {
        const [lord, years] = lords[(first + step) % 9] ?? ["ketu", 7];
        const end = start + ((to - from) * years) / 120;
        const current = now >= start && now < end;
        const view: DasaView = {
          level: depth,
          lord: terms().bodies[lord].name,
          start: shortDate(start, zone),
          end: shortDate(end, zone),
          current,
          parts:
            current && depth < 4
              ? level((depth + 1) as 2 | 3 | 4, (first + step) % 9, start, end)
              : [],
        };
        start = end;
        return view;
      });
    };
    return level(1, 3, birth, birth + 120 * 365.25 * 86_400_000);
  };

  const chartView = (birth: BirthInput): ChartView => {
    const { place, when } = birth;
    const at = Date.parse(`${when.date}T${when.time.slice(0, 5)}:00Z`);
    const pieces = (chart: ViewChart): readonly PieceView[] =>
      POINTS.map((body) => {
        const degrees = longitude(body, at, place.longitude);
        const parts = Number(chart.slice(1));
        const board = chart === "D1" || chart === "D9" || chart === "D10";
        const sign = board
          ? signIn(chart, degrees)
          : (((Math.floor((degrees * parts) / 30) % 12) + 1) as SignNumber);
        const inSign = degrees % 30;
        return {
          body,
          name: terms().bodies[body].name,
          shortName: terms().bodies[body].short,
          sign,
          degree:
            chart === "D1"
              ? `${Math.floor(inSign)}°${String(Math.floor((inSign % 1) * 60)).padStart(2, "0")}′`
              : "",
          nakshatra: terms().nakshatras[Math.floor((degrees * 27) / 360)] ?? "",
          starLord: chart === "D1" ? terms().bodies.moon.name : "",
        };
      });
    const charts = Object.fromEntries(VIEW_CHARTS.map((c) => [c, pieces(c)])) as Record<
      ViewChart,
      readonly PieceView[]
    >;
    const moonSign = signIn("D1", longitude("moon", at, place.longitude));
    const jupiterSign = signIn("D1", longitude("jupiter", at, place.longitude));
    const hour = Number(when.time.slice(0, 2));
    const clock = (h: number, m: string): string =>
      `${String((h + 24) % 24).padStart(2, "0")}:${m}`;
    return {
      kind: "chart",
      charts,
      day: dayView(place, when.date),
      holds: [
        {
          id: "lagnam",
          text: say([
            `லக்னம் ${clock(hour - 1, "12")} முதல் ${clock(hour + 1, "20")} வரை மாறாது.`,
            `The Lagnam holds from ${clock(hour - 1, "12")} to ${clock(hour + 1, "20")}.`,
          ]),
        },
        {
          id: "d9",
          text: say([
            `நவாம்ச லக்னம் ${clock(hour, "02")} முதல் ${clock(hour, "15")} வரை மாறாது.`,
            `The D9 Lagnam holds from ${clock(hour, "02")} to ${clock(hour, "15")}.`,
          ]),
        },
        {
          id: "d60",
          text: say([
            "சஷ்டியாம்ச லக்னம் சுமார் 2 நிமிடத்துக்கு ஒருமுறை மாறும்.",
            "The D60 Lagnam changes about every 2 minutes.",
          ]),
        },
      ],
      highlights: [
        {
          id: "moon",
          title: placed("moon", moonSign),
          reason: say([
            "சந்திரன் இந்த ராசியில் அமைதியாக இருக்கிறது. பிறந்த நாள் முழுவதும் இது மாறவில்லை.",
            "The Moon rests in this sign, and stayed there for the whole day of birth.",
          ]),
          source: say(SOURCE),
        },
        {
          id: "jupiter",
          title: placed("jupiter", jupiterSign),
          reason: say([
            "குரு இந்த ராசியில் ஏறக்குறைய ஓராண்டு தங்கியிருக்கும் காலத்தில் நீங்கள் பிறந்தீர்கள்.",
            "You were born during the year or so that Jupiter spends in this sign.",
          ]),
          source: say(SOURCE),
        },
      ],
      dasa: dasas(at, place.zone),
      facts: [
        {
          id: "accuracy",
          text: say([
            "பிறந்த நேரம் ஒரு நிமிடம் மாறினால் லக்னம் சுமார் கால் பாகை நகரும்.",
            "One minute in the birth time moves the Lagnam by about a quarter of a degree.",
          ]),
        },
      ],
    };
  };

  /** London goes through 01:00 to 02:00 twice on the last Sunday of October. */
  const timeQuestion = (birth: BirthInput): TimeQuestion | undefined => {
    const { month, day, weekday } = partsOf(birth.when.date);
    const twice =
      birth.place.zone === "Europe/London" &&
      month === 10 &&
      weekday === 0 &&
      day > 24 &&
      birth.when.time.startsWith("01:");
    if (!twice || birth.timeChoice) return undefined;
    return {
      kind: "timeQuestion",
      text: say([
        `அன்று கடிகாரம் ஒரு மணி நேரம் பின்னோக்கி மாற்றப்பட்டது. அதனால் ${birth.when.time} இருமுறை வந்தது.`,
        `The clocks went back an hour that night, so ${birth.when.time} came twice.`,
      ]),
      choices: [
        { id: "first", label: say(["முதல் முறை, கோடை நேரம்", "The first time, summer time"]) },
        { id: "second", label: say(["இரண்டாம் முறை, இயல்பு நேரம்", "The second time, standard time"]) },
      ],
    };
  };

  // Reading a question is real already: it calculates nothing. Only the towns, the start of the
  // Tamil months and today come from the fake.
  const ask = createAsk(acceptedNames());
  const findPlaces = (name: string): readonly PlaceMatch[] =>
    fakePlaces(name, language)
      .filter((place) => isWholeName(name, place.id))
      .map((place) => ({ place, written: true, worth: 7 }));

  return {
    setLanguage: async (next) => {
      language = next;
    },
    findPlaces: async (text) => {
      await wait();
      return fakePlaces(text, language);
    },
    day: async (place, date) => {
      await wait();
      return dayView(place, date);
    },
    chart: async (birth) => {
      await wait();
      return timeQuestion(birth) ?? chartView(birth);
    },
    squares: async (board, body) => squaresOf(board, body),
    search,
    async *openingTimes([board], owner, signal) {
      if (!board) return;
      // An invented rule: morning hours on every ninth day, moved by the owner's nakshatra.
      let sent = 0;
      for (let day = owner.nakshatra % 9; sent < 12; day += 9) {
        const date = addDays(board.from, day);
        if (date > board.to) break;
        await wait();
        if (signal.aborted) return;
        const start = Date.parse(`${date}T04:12:00Z`) + (day % 5) * 9 * 60_000;
        const view = windowView(board, { start, end: start + 96 * 60_000 });
        const star = terms().nakshatras[owner.nakshatra - 1] ?? "";
        const reason: Highlight = {
          id: "opening",
          title: say([`${star} நட்சத்திரத்துக்கு இசைவான காலை`, `A morning that suits ${star}`]),
          reason: say([
            "முன்னோட்டத்துக்கான எடுத்துக்காட்டு. உண்மையான விதி இன்னும் இணைக்கப்படவில்லை.",
            "An example for the preview. The real rule is not connected yet.",
          ]),
          source: say(SOURCE),
        };
        yield { kind: "window", window: { ...view, highlights: [reason, ...view.highlights] } };
        sent++;
      }
      yield { kind: "finished", total: sent, suggestions: [] };
    },
    compare: async (slots, board, owner) => {
      await wait();
      return {
        slots: slots.map((slot) => slotView(slot, board)),
        facts: [
          {
            id: "invented",
            text: owner
              ? say(["திறப்புக்கான விதிகள் இன்னும் இல்லை.", "There is no rule for openings yet."])
              : say(["விதிகள் இன்னும் இல்லை.", "There is no rule yet."]),
          },
        ],
      };
    },
    sharedWith: async (): Promise<readonly SharedView[]> => {
      await wait();
      return PEOPLE.map((p, index) => ({
        id: `invented-${index}`,
        person: say(p.person),
        born: say(SOURCE),
        known: say(p.known),
        shared: say(p.shared),
        rarity: say(p.rarity),
        source: say(SOURCE),
      }));
    },
    ask: async (text, current, answers = {}) => {
      await wait();
      const today = wallClock(now(), current.place.zone).date;
      const context = { today, current, findPlaces, tamilMonthStart, answers };
      return askView(ask(text, context), language);
    },
  };
}
