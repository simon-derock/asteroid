/** Where a rule stands in its source text, so that each language can say it in its own words. */
export interface Citation {
  readonly unit: "verse" | "page";
  /** Chapter and verse as printed, such as `7.116` or `33.1–13`. */
  readonly numbers: string;
  readonly several: boolean;
  readonly part?: CitedPart;
}

const PARTS = {
  "first half": "firstHalf",
  "second half": "secondHalf",
  "first part": "firstPart",
  "second part": "secondPart",
} as const;
export type CitedPart = (typeof PARTS)[keyof typeof PARTS] | "note";

const FORM =
  /^(?<page>pages? )?(?<from>\d+(?:\.\d+)?)(?:[-–](?<to>\d+))?(?:, (?:(?<part>(?:first|second) (?:half|part))|note \w))?$/;

/**
 * Reads the `source.verse` of a rule: `7.116`, `33.1-13`, `11.2, first half`, `7.2, note f` or
 * `page 17`. Anything else is an error, because it could not be shown in Tamil.
 */
export function citation(verse: string): Citation {
  const found = FORM.exec(verse)?.groups;
  if (found === undefined) throw new RangeError(`not a verse or page: ${verse}`);
  const { page, from, to, part } = found;
  const named = part === undefined ? undefined : PARTS[part as keyof typeof PARTS];
  const cited = named ?? (verse.includes("note") ? "note" : undefined);
  return {
    unit: page === undefined ? "verse" : "page",
    numbers: to === undefined ? `${from}` : `${from}–${to}`,
    several: to !== undefined,
    ...(cited === undefined ? {} : { part: cited }),
  };
}
