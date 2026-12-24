import type { Board, PlaceChoice } from "../../present/contract.ts";
import { acceptedNames } from "../../present/index.ts";
import { type Ask, type AskContext, createAsk } from "../ask.ts";
import type { FindPlaces } from "../places.ts";

// A small world for tests: a fixed day, a few towns and the month starts of two years.

/** A Thursday. */
export const TODAY = "2026-12-24";

const place = (id: string, name: string, detail: string, zone = "Asia/Kolkata"): PlaceChoice => ({
  id,
  name,
  detail,
  latitude: 10,
  longitude: 78,
  zone,
});

const TOWNS: readonly (readonly [spellings: string, place: PlaceChoice])[] = [
  ["madurai மதுரை", place("madurai", "Madurai", "Madurai, Tamil Nadu, India")],
  ["chennai சென்னை madras", place("chennai", "Chennai", "Chennai, Tamil Nadu, India")],
  [
    "coimbatore கோயம்புத்தூர் கோவை kovai",
    place("kovai", "Coimbatore", "Coimbatore, Tamil Nadu, India"),
  ],
  ["salem சேலம்", place("salem", "Salem", "Salem, Tamil Nadu, India")],
  ["salem", place("salem-or", "Salem", "Oregon, United States", "America/Los_Angeles")],
  [
    "trichy திருச்சி tiruchirappalli",
    place("trichy", "Tiruchirappalli", "Tiruchirappalli, Tamil Nadu, India"),
  ],
  ["thanjavur தஞ்சாவூர் தஞ்சை", place("thanjavur", "Thanjavur", "Thanjavur, Tamil Nadu, India")],
  [
    "tirunelveli திருநெல்வேலி நெல்லை",
    place("nellai", "Tirunelveli", "Tirunelveli, Tamil Nadu, India"),
  ],
  [
    "kanya_kumari கன்னியாகுமரி kanyakumari",
    place("kumari", "Kanniyakumari", "Kanniyakumari, Tamil Nadu, India"),
  ],
  ["guruvayur குருவாயூர்", place("guruvayur", "Guruvayur", "Thrissur, Kerala, India")],
  ["theni தேனி", place("theni", "Theni", "Theni, Tamil Nadu, India")],
  ["cuddalore கடலூர்", place("cuddalore", "Cuddalore", "Cuddalore, Tamil Nadu, India")],
  ["singapore சிங்கப்பூர்", place("singapore", "Singapore", "Singapore", "Asia/Singapore")],
  ["new_york", place("new-york", "New York", "New York, United States", "America/New_York")],
  ["london லண்டன்", place("london", "London", "England, United Kingdom", "Europe/London")],
  ["london", place("london-on", "London", "Ontario, Canada", "America/Toronto")],
];

export const findPlaces: FindPlaces = (name) => {
  const key = name.toLowerCase().replace(/ /g, "_");
  return TOWNS.flatMap(([spellings, town]) =>
    spellings.split(" ").includes(key) ? [{ place: town, written: true, worth: 7 }] : [],
  );
};

/** Chennai, by tamilMonth.v1, from tests/golden/tamil-dates-2026-2027.json. Chithirai first. */
const MONTH_STARTS: Readonly<Record<number, readonly string[]>> = {
  2026: [
    "2026-04-14",
    "2026-05-15",
    "2026-06-15",
    "2026-07-17",
    "2026-08-17",
    "2026-09-17",
    "2026-10-18",
    "2026-11-17",
    "2026-12-16",
    "2026-01-14",
    "2026-02-13",
    "2026-03-15",
  ],
  2027: [
    "2027-04-14",
    "2027-05-15",
    "2027-06-16",
    "2027-07-17",
    "2027-08-17",
    "2027-09-17",
    "2027-10-18",
    "2027-11-17",
    "2027-12-16",
    "2027-01-15",
    "2027-02-13",
    "2027-03-15",
  ],
};

export const tamilMonthStart: AskContext["tamilMonthStart"] = (month, year) =>
  MONTH_STARTS[year]?.[month - 1];

export const CURRENT: Board = {
  placements: [{ body: "mars", chart: "D1", sign: 10, wish: "must" }],
  from: "2026-12-24",
  to: "2027-12-23",
  place: place("chennai", "Chennai", "Chennai, Tamil Nadu, India"),
};

export const CONTEXT: AskContext = { today: TODAY, current: CURRENT, findPlaces, tamilMonthStart };

export const ask: Ask = createAsk(acceptedNames());
