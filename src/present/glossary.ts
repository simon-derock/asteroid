import type { Bilingual } from "./bilingual.ts";
import { acceptedNames } from "./spellings.ts";
import {
  CALENDAR_MONTHS,
  CHART_NAMES,
  CONCEPTS,
  DASA_LEVELS,
  KARANAS,
  NAKSHATRAS,
  PAKSHAS,
  PIECES,
  type ShortTerm,
  SIGNS,
  SOURCE_TITLES,
  TAMIL_MONTHS,
  TITHIS,
  WEEKDAYS,
  YOGAS,
} from "./terms.ts";

type Row = readonly string[];

const numbered = (terms: readonly Bilingual[], accepted?: readonly (readonly string[])[]) =>
  terms.map(
    (term, i): Row => [
      String(i + 1),
      term.ta,
      term.en,
      ...(accepted ? [others(term, accepted[i])] : []),
    ],
  );

const withShort = (
  terms: Readonly<Record<string, ShortTerm>>,
  accepted: Readonly<Record<string, readonly string[]>>,
) =>
  Object.entries(terms).map(
    ([key, term]): Row => [
      term.ta,
      term.short.ta,
      term.en,
      term.short.en,
      others(term, accepted[key]),
    ],
  );

/** What the app also understands when it is typed. */
function others(term: Bilingual, accepted: readonly string[] = []): string {
  return accepted.filter((name) => name !== term.ta && name !== term.en.toLowerCase()).join(", ");
}

function table(title: string, head: Row, rows: readonly Row[]): string {
  const line = (cells: Row) => `| ${cells.join(" | ")} |`;
  return [`## ${title}`, "", line(head), line(head.map(() => "---")), ...rows.map(line)].join("\n");
}

const NAMES = ["Tamil", "English"];
const NUMBERED = ["No.", ...NAMES];
const READ = "Also understood";

/** The text of `docs/glossary.md`. A test keeps the file equal to it. */
export function glossary(): string {
  const read = acceptedNames();
  const plain = (terms: Readonly<Record<string, Bilingual>>) =>
    Object.values(terms).map((term): Row => [term.ta, term.en]);
  const short = ["Tamil", "Short", "English", "Short", READ];
  const sections = [
    table("Planets and Lagnam", short, withShort(PIECES, read.pieces)),
    table("Signs", short, withShort(SIGNS, read.signs)),
    table("Nakshatras", [...NUMBERED, READ], numbered(NAKSHATRAS, read.nakshatras)),
    table("Pakshas", NAMES, plain(PAKSHAS)),
    table("Tithis", NUMBERED, numbered(TITHIS)),
    table("Yogas", NUMBERED, numbered(YOGAS)),
    table("Karanas", NAMES, plain(KARANAS)),
    table("Weekdays", [...NUMBERED, READ], numbered(WEEKDAYS, read.weekdays)),
    table("Tamil months", [...NUMBERED, READ], numbered(TAMIL_MONTHS, read.tamilMonths)),
    table("Calendar months", [...NUMBERED, READ], numbered(CALENDAR_MONTHS, read.calendarMonths)),
    table(
      "Charts",
      ["Chart", ...NAMES],
      Object.entries(CHART_NAMES).map(([chart, term]) => [chart, term.ta, term.en]),
    ),
    table("Dasa levels", NUMBERED, numbered(DASA_LEVELS)),
    table("Other terms", NAMES, plain(CONCEPTS)),
    table("Source texts", NAMES, plain(SOURCE_TITLES)),
  ];
  return `# Glossary

The one approved Tamil and English form of every astrological term (L10N-003).

This file is generated from \`src/present/terms.ts\` and \`src/present/spellings.ts\`. Change those, then run \`npx vitest run -u src/present/glossary.test.ts\`.

${sections.join("\n\n")}
`;
}
