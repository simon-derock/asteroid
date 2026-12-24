import { lagnamStay } from "../chart/index.ts";
import { type DatedTamilDay, datedTamilDayAt, limbsDuring } from "../panchangam/index.ts";
import type { Board, CompareView, Language, Placement, Slot } from "../present/contract.ts";
import { type JudgedSlot, type Lasting, plainFact, slotView } from "../present/index.ts";
import { ownerFromNakshatra } from "../rules/index.ts";
import { type Sources, sourcesAt, windowsOf, windowsWhere, wishesOf } from "../solver/index.ts";
import type { Sign } from "../units/angle.ts";
import { type Interval, interval, utcMs } from "../units/instant.ts";
import { addDays, instantOf } from "../units/zone-index.ts";
import type { Loaded } from "./data.ts";
import { viewAt } from "./day.ts";
import { findingsWithin, inGroup, type RuleGroup } from "./findings.ts";
import { starOf } from "./openings.ts";
import { dateFrom, firstInstantOf, type Site, siteOf, timeFrom } from "./site.ts";
import { piecesOf } from "./squares.ts";

const MINUTE_MS = 60_000;

/** What all the slots are looked at with. */
interface Looking {
  readonly loaded: Loaded;
  readonly board: Board;
  readonly site: Site;
  readonly sources: Sources;
  readonly group: RuleGroup;
  readonly language: Language;
}

/**
 * Fixed times side by side (MUH-003), in the order in which they were given. Each one shows what
 * it has. Nothing is counted or ranked, and what is not there is not mentioned (POS-001).
 */
export function compareSlots(
  loaded: Loaded,
  slots: readonly Slot[],
  board: Board,
  owner: { readonly nakshatra?: number } | undefined,
  language: Language,
): CompareView {
  const site = siteOf(loaded.zones, board.place);
  const star = owner?.nakshatra;
  const known = star === undefined ? undefined : ownerFromNakshatra(starOf(star));
  const sources = sourcesAt(loaded.index, site, known);
  const group: RuleGroup = owner === undefined ? "yoga" : "opening";
  const looking: Looking = { loaded, board, site, sources, group, language };
  const rules = inGroup(loaded.rules, group, sources);
  const none = { kind: group === "opening" ? "noOpeningRule" : "noRule" } as const;
  return {
    slots: slots.map((slot) => slotView(judged(slot, looking), site.clock, language)),
    facts: rules.some(({ effect }) => effect === "supports") ? [] : [plainFact(none, language)],
  };
}

function judged(slot: Slot, looking: Looking): JudgedSlot {
  const { loaded, board, site, sources, group, language } = looking;
  const { sky } = loaded.index;
  const { during, clocksMove } = timeOf(slot, site);
  const tamilDays = tamilDaysIn(loaded, during, site);
  const lagnam = sources.lagnamAt ? lagnamIn(loaded, during, site) : [];
  const looks = tamilDays.length > 0 ? tamilDays.map(({ start }) => start) : [during.start];
  const noLimbs = { tithi: [], nakshatra: [], yoga: [], karana: [] };
  return {
    ...during,
    tamilDays,
    lagnam,
    nakshatra: limbsDuring(sky, "nakshatra", during),
    tithi: limbsDuring(sky, "tithi", during),
    pieces: board.placements.flatMap((piece) => standing(piece, during, looking)),
    findings: findingsWithin(loaded, during, group, sources),
    limits: [
      ...(sources.lagnamAt ? [] : [{ kind: "noLagnam" } as const]),
      ...(clocksMove ? [{ kind: "clocksMove" } as const] : []),
    ],
    dayFacts: looks.flatMap((at) => {
      const when = utcMs(Math.max(at, during.start));
      return viewAt(sky, when, noLimbs, site, language).facts;
    }),
  };
}

/** Throws a RangeError for a slot without a length. */
function timeOf({ date, from, to }: Slot, site: Site) {
  const [first, opens, closes] = [dateFrom(date), timeFrom(from), timeFrom(to)];
  const minutes = closes.hour * 60 + closes.minute - (opens.hour * 60 + opens.minute);
  if (minutes === 0) throw new RangeError(`a slot without a length: ${from} to ${to}`);
  const last = minutes < 0 ? addDays(first, 1) : first;
  const start = firstInstantOf(first, opens, site);
  const end = firstInstantOf(last, closes, site);
  const isClear = (day: typeof first, time: typeof opens): boolean =>
    instantOf({ date: day, time }, site.zone).kind === "one";
  return {
    // Clocks that move forward can skip a short slot. It then begins when they are moved.
    during: interval(start, end > start ? end : utcMs(start + minutes * MINUTE_MS)),
    clocksMove: !isClear(first, opens) || !isClear(last, closes),
  };
}

/** Where the Sun does not rise there is no Tamil day, and the facts say so. */
function tamilDaysIn({ index: { sky } }: Loaded, during: Interval, { place, clock }: Site) {
  const days: Lasting<DatedTamilDay>[] = [];
  let at = during.start;
  while (at < during.end) {
    const value = datedTamilDayAt(sky, place, clock, at);
    if (value.kind === "noSunrise") break;
    days.push({ start: value.sunrise, end: value.nextSunrise, value });
    at = value.nextSunrise;
  }
  return days;
}

function lagnamIn({ index: { sky } }: Loaded, during: Interval, { place }: Site) {
  const signs: Lasting<Sign>[] = [];
  let at = during.start;
  while (at < during.end) {
    const rising = lagnamStay(sky, place, "D1", at);
    if (rising.kind === "polar") break;
    const { sign, from, until } = rising.stay;
    signs.push({ start: from.at, end: until.at, value: sign });
    at = until.at;
  }
  return signs;
}

/** When a piece stands in its square. Near the poles there is no Lagnam to stand anywhere. */
function standing(
  piece: Placement,
  during: Interval,
  { board, sources }: Looking,
): readonly Lasting<Placement>[] {
  if (piece.body === "lagnam" && sources.lagnamAt === undefined) return [];
  // One piece alone is a search of its own, and its wish does not matter here.
  const alone = { ...board, placements: [{ ...piece, wish: "must" as const }] };
  const of = wishesOf(piecesOf(alone)).must;
  return windowsWhere({ kind: "all", of }, windowsOf([during]), sources).map((window) => ({
    ...window,
    value: piece,
  }));
}
