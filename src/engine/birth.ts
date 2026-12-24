import {
  bodyStay,
  chartAt,
  type DivisionalChart,
  divisionalChartAt,
  lagnamStay,
  VARGAS,
  vimshottari,
} from "../chart/index.ts";
import type { Sky } from "../ephemeris/index.ts";
import type {
  BirthInput,
  ChartView,
  Language,
  TimeQuestion,
  ViewChart,
} from "../present/contract.ts";
import { chartView, type Hold, timeQuestion } from "../present/index.ts";
import type { UtcMs } from "../units/instant.ts";
import type { InstantMatch } from "../units/zone-index.ts";
import type { Loaded } from "./data.ts";
import { dayOfBirth } from "./day.ts";
import { findingsAt } from "./findings.ts";
import { instantsOf, type Site, siteOf, timeFrom } from "./site.ts";

/** The chart of a birth, or a question when a clock change makes its time unclear (TIME-002). */
export function chartOf(
  loaded: Loaded,
  birth: BirthInput,
  language: Language,
): ChartView | TimeQuestion {
  const site = siteOf(loaded.zones, birth.place);
  const match = instantsOf(birth.when, site);
  const at = chosenInstant(match, birth.timeChoice);
  if (at === undefined) {
    const { hour, minute } = timeFrom(birth.when.time);
    return timeQuestion(match.kind as "repeated" | "skipped", hour * 60 + minute, language);
  }
  const { sky } = loaded.index;
  const { place, clock } = site;
  return chartView(
    {
      at,
      day: dayOfBirth(sky, at, site, language),
      rasi: chartAt(sky, place, at),
      charts: dividedCharts(sky, at, site),
      holds: holdsAround(sky, at, site),
      dasa: vimshottari(sky, at),
      now: loaded.now(),
      findings: findingsAt(loaded, site, at),
    },
    clock,
    language,
  );
}

/** Undefined while the user has not chosen between two instants. */
export function chosenInstant(match: InstantMatch, choice: string | undefined): UtcMs | undefined {
  switch (match.kind) {
    case "one":
      return match.instant;
    case "repeated":
      return choice === "first" || choice === "second" ? match[choice] : undefined;
    case "skipped":
      return choice === "withOldOffset" || choice === "withNewOffset" ? match[choice] : undefined;
  }
}

type DividedCharts = Readonly<Record<Exclude<ViewChart, "D1">, DivisionalChart>>;

function dividedCharts(sky: Sky, at: UtcMs, { place }: Site): DividedCharts {
  const charts = VARGAS.filter((varga) => varga !== "D1").map((varga) => [
    varga,
    divisionalChartAt(sky, place, varga, at),
  ]);
  return Object.fromEntries(charts) as DividedCharts;
}

/** The Lagnam in the charts that can be searched, and the Moon, the fastest of the rest (CHART-004). */
function holdsAround(sky: Sky, at: UtcMs, { place }: Site): readonly Hold[] {
  const lagnam = (["D1", "D9", "D10"] as const).flatMap((chart): Hold[] => {
    const rising = lagnamStay(sky, place, chart, at);
    return rising.kind === "rising" ? [{ piece: "lagnam", chart, stay: rising.stay }] : [];
  });
  return [...lagnam, { piece: "moon", chart: "D1", stay: bodyStay(sky, "moon", "D1", at) }];
}
