import { chartAt } from "../chart/index.ts";
import { type Arrangement, matchBoard, matchChart, type People } from "../fame/index.ts";
import type { BirthInput, Board, Language, SharedView } from "../present/contract.ts";
import { sharedView } from "../present/index.ts";
import { type Sign, sign } from "../units/angle.ts";
import { chosenInstant } from "./birth.ts";
import type { Loaded } from "./data.ts";
import { instantsOf, siteOf } from "./site.ts";

/** Enough to tap through. The rarest come first (FAME-002). */
const MOST_PEOPLE = 20;
const COLLECTION = { ta: "விக்கித்தரவு", en: "Wikidata" };

/** Well-known people who share something with a birth, or were born under a board. */
export function peopleLike(
  loaded: Loaded,
  people: People,
  subject: BirthInput | Board,
  language: Language,
): readonly SharedView[] {
  const options = { language, limit: MOST_PEOPLE };
  const isBoard = "placements" in subject;
  const matches = isBoard
    ? matchBoard(people, placedOn(subject), options)
    : matchChart(people, bornUnder(loaded, subject), options);
  return matches.map((match) =>
    sharedView({ ...match, with: isBoard ? "board" : "birth", source: COLLECTION }, language),
  );
}

const NOTHING: Arrangement = { D1: {}, D9: {} };

/** Nothing while a clock change leaves two births to choose from (TIME-002). */
function bornUnder({ index, zones }: Loaded, birth: BirthInput): Arrangement {
  const site = siteOf(zones, birth.place);
  const at = chosenInstant(instantsOf(birth.when, site), birth.timeChoice);
  if (at === undefined) return NOTHING;
  const { bodies } = chartAt(index.sky, site.place, at);
  const signsIn = (chart: "D1" | "D9") =>
    Object.fromEntries(
      Object.entries(bodies).map(([body, { longitude }]) => [body, index.signIn(chart, longitude)]),
    );
  return arrangementOf(signsIn("D1"), signsIn("D9"));
}

function placedOn({ placements }: Board): Arrangement {
  const signsIn = (chart: "D1" | "D9") =>
    Object.fromEntries(
      placements
        .filter((piece) => piece.chart === chart)
        .map((piece) => [piece.body, sign(piece.sign)]),
    );
  return arrangementOf(signsIn("D1"), signsIn("D9"));
}

type Signs = Readonly<Record<string, Sign>>;

/** Leaves out what is never known of people without a birth time (FAME-003). */
function arrangementOf(d1: Signs, d9: Signs): Arrangement {
  const { lagnam: _, ketu: __, ...D1 } = d1;
  const { lagnam: ___, ketu: ____, moon: _____, ...D9 } = d9;
  return { D1, D9 };
}
