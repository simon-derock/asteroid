import { type AskContext, askView, createAsk, placeFinder } from "../ask/index.ts";
import { tamilMonthStart } from "../panchangam/index.ts";
import type { PlaceData } from "../places/index.ts";
import type { AskAnswers, AskView, Board, Language, PlaceChoice } from "../present/contract.ts";
import { acceptedNames } from "../present/index.ts";
import { type CivilDate, localTimeAt } from "../units/zone-index.ts";
import type { Loaded } from "./data.ts";
import { siteOf } from "./site.ts";

type Reader = (
  loaded: Loaded,
  places: PlaceData | undefined,
  text: string,
  current: Board,
  answers: AskAnswers,
  language: Language,
) => AskView;

/**
 * Prepares the word lists once. Without the places, a town is given back as not understood, so an
 * answer that cannot wait, such as one that points to help, never depends on another file.
 */
export function questionReader(): Reader {
  const ask = createAsk(acceptedNames());
  return (loaded, places, text, current, answers, language) => {
    const { zone } = siteOf(loaded.zones, current.place);
    const context: AskContext = {
      today: isoOf(localTimeAt(loaded.now(), zone).date),
      current,
      findPlaces: places === undefined ? () => [] : placeFinder(places, language),
      tamilMonthStart: (month, year, place) => monthStartAt(loaded, month, year, place),
      answers,
    };
    return askView(ask(text, context), language);
  };
}

function monthStartAt(
  { index, zones }: Loaded,
  month: number,
  year: number,
  choice: PlaceChoice,
): string | undefined {
  if (year < 1900 || year > 2099) return undefined;
  const { place, clock } = siteOf(zones, choice);
  const start = tamilMonthStart(index.sky, place, clock, month, year);
  return "kind" in start ? undefined : isoOf(start);
}

const isoOf = ({ year, month, day }: CivilDate): string =>
  [year, month, day].map((part) => String(part).padStart(2, "0")).join("-");
