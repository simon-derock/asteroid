import { bordersOf, type Condition, type Example, holds, isComplete, leavesOf } from "./judge.ts";

// Checks a rule file against SPEC.md section 8 and gives every problem it finds as one line.

const BODIES = ["sun", "moon", "mars", "mercury", "jupiter", "venus", "saturn", "rahu", "ketu"];
const POINTS = ["lagnam", ...BODIES];
const LORDS = BODIES.slice(0, 7);
const LAST: Readonly<Record<string, number>> = {
  vaaram: 7,
  tithi: 30,
  nakshatra: 27,
  yoga: 27,
  karana: 60,
};
const CIRCLE = 1_296_000_000;

const RULE_KEYS = "id name source variant effect status explanation when notes examples".split(" ");
const KEYS: Readonly<Record<string, readonly string[]>> = {
  all: ["of"],
  any: ["of"],
  not: ["of"],
  atLeast: ["count", "of"],
  inSign: ["body", "chart", "signs"],
  inHouse: ["body", "from", "houses"],
  together: ["bodies"],
  aspects: ["from", "to", "by"],
  ownsHouse: ["body", "houses"],
  dignity: ["body", "oneOf"],
  clearOfSun: ["body"],
  panchangam: ["limb", "oneOf"],
  starCount: ["oneOf"],
  dayPart: ["oneOf"],
  tamilDate: ["month", "days"],
};

export interface RuleFile {
  id: string;
  name: { ta: string; en: string };
  source: { text: string; verse: string; link: string };
  variant: string;
  effect: string;
  status: string;
  explanation: { ta: string; en: string };
  when: Condition;
  notes: string[];
  examples: Example[];
}

type Fields = Record<string, unknown>;

/** Every problem in a rule file. An empty list means it is well formed and its examples prove it. */
export function problemsIn(data: unknown): string[] {
  const rule = data as RuleFile;
  const form = formProblems(rule as unknown as Fields);
  return form.length > 0 ? form : exampleProblems(rule);
}

function formProblems(rule: Fields): string[] {
  const found: string[] = [];
  const need = (truth: boolean, message: string): void => {
    if (!truth) found.push(message);
  };
  need(sameKeys(rule, RULE_KEYS), `the fields must be ${RULE_KEYS.join(", ")}`);
  if (found.length > 0) return found;
  need(/^(yoga|opening)\.[a-z0-9-]+\.[a-z]$/.test(String(rule.id)), "id is not like yoga.name.a");
  need(["supports", "weakens", "neutral"].includes(String(rule.effect)), "effect is unknown");
  need(rule.status === "draft", "only an astrologer can change the status from draft");
  need(isText(rule.variant), "variant is empty");
  need(Array.isArray(rule.notes) && rule.notes.every(isText), "notes must be a list of texts");
  for (const key of ["name", "explanation"]) {
    const texts = rule[key] as Fields;
    need(sameKeys(texts, ["ta", "en"]), `${key} needs ta and en`);
    need(/^[^A-Za-z]*[\u0B80-\u0BFF][^A-Za-z]*$/.test(String(texts?.ta)), `${key}.ta is not Tamil`);
    need(/^[^\u0B80-\u0BFF]*[A-Za-z][^\u0B80-\u0BFF]*$/.test(String(texts?.en)), `${key}.en`);
  }
  const source = rule.source as Fields;
  need(sameKeys(source, ["text", "verse", "link"]), "source needs text, verse and link");
  need(isText(source?.text) && /\d/.test(String(source?.verse)), "source needs a verse number");
  const page = /^https:\/\/archive\.org\/details\/[\w.-]+\/page\/n\d+$/;
  need(page.test(String(source?.link)), "source.link must open the scanned page");
  return [...found, ...conditionProblems(rule.when, "when")];
}

function conditionProblems(data: unknown, path: string): string[] {
  const condition = (data ?? {}) as Fields;
  const keys = KEYS[String(condition.kind)];
  if (keys === undefined) return [`${path}: ${condition.kind} is not a condition of SPEC.md`];
  const extra = Object.keys(condition).filter((key) => key !== "kind" && !keys.includes(key));
  const absent = keys.filter((key) => key !== "by" && !(key in condition));
  if (extra.length + absent.length > 0) return [`${path}: wrong fields ${[...extra, ...absent]}`];

  const parts = condition.of;
  if (condition.kind === "not") return conditionProblems(parts, `${path}.of`);
  if (Array.isArray(parts)) {
    const inside = parts.flatMap((part, i) => conditionProblems(part, `${path}.of[${i}]`));
    const count = condition.count ?? 1;
    const fits = isWhole(count, 1, parts.length);
    return fits ? inside : [`${path}: count does not fit ${parts.length} parts`, ...inside];
  }
  const wrong = Object.entries(condition)
    .filter(([key, value]) => key !== "kind" && !valueFits(condition, key, value))
    .map(([key]) => `${path}.${key} is out of range`);
  return wrong;
}

/** `{ lordOf: 9 }` may stand wherever a planet may. */
function isLord(value: unknown): boolean {
  return sameKeys(value, ["lordOf"]) && isWhole((value as Fields).lordOf, 1, 12);
}

function valueFits(condition: Fields, key: string, value: unknown): boolean {
  const list = (fits: (item: unknown) => boolean, least = 1): boolean =>
    Array.isArray(value) &&
    value.length >= least &&
    new Set(value.map((item) => JSON.stringify(item))).size === value.length &&
    value.every(fits);
  switch (key) {
    case "signs":
    case "houses":
    case "by":
      return list((item) => isWhole(item, 1, 12));
    case "bodies":
      return list((item) => BODIES.includes(String(item)) || isLord(item), 2);
    case "oneOf":
      if (condition.kind === "dignity") {
        return list((item) => ["exalted", "own", "debilitated"].includes(String(item)));
      }
      return list((item) => isWhole(item, 1, lastOf(condition)));
    case "month":
      return isWhole(value, 1, 12);
    case "days":
      return list((item) => isWhole(item, 1, 32));
    case "chart":
      return ["D1", "D9", "D10"].includes(String(value));
    case "limb":
      return String(value) in LAST;
    case "from":
      if (condition.kind === "aspects") return BODIES.includes(String(value)) || isLord(value);
      return (
        ["lagnam", "moon", "sun", "birthMoon"].includes(String(value)) && value !== condition.body
      );
    case "to":
      if (isLord(value)) return JSON.stringify(value) !== JSON.stringify(condition.from);
      return isWhole(value, 1, 12) || (BODIES.includes(String(value)) && value !== condition.from);
    case "body":
      if (isLord(value)) return true;
      if (condition.kind === "inSign") return POINTS.includes(String(value));
      if (condition.kind === "inHouse") return BODIES.includes(String(value));
      return LORDS.includes(String(value));
    default:
      return false;
  }
}

/** RULE-004: right answers, one match, one miss, and both borders of every single condition. */
function exampleProblems(rule: RuleFile): string[] {
  const found: string[] = [];
  const leaves = leavesOf(rule.when);
  const usable = rule.examples.filter((example, i) => {
    const values = Object.values(example.longitudes);
    const whole = values.every((value) => isWhole(value, 0, CIRCLE - 1));
    const complete = leaves.every((leaf) => isComplete(leaf, example));
    const inRange = whole && othersFit(example);
    if (!inRange || !complete) found.push(`example ${i}: a value is missing or out of range`);
    else if (holds(rule.when, example) !== example.holds) found.push(`example ${i}: wrong answer`);
    return inRange && complete;
  });
  for (const answer of [true, false]) {
    if (!usable.some((example) => example.holds === answer)) found.push(`no example is ${answer}`);
  }
  leaves.forEach((leaf, i) => {
    const shown = new Set(usable.flatMap((example) => bordersOf(leaf, example)));
    if (shown.size < 2) found.push(`condition ${i} (${leaf.kind}): a border has no example`);
  });
  return found;
}

function lastOf({ kind, limb }: Fields): number {
  if (kind === "starCount") return 27;
  return kind === "dayPart" ? 8 : (LAST[String(limb)] ?? 0);
}

/** The values of an example that are not longitudes. */
function othersFit({ limbs = {}, owner = {}, dayPart = 0, tamilDate, backward }: Example): boolean {
  return (
    Object.entries(limbs).every(([limb, value]) => isWhole(value, 1, LAST[limb] ?? 0)) &&
    isWhole(owner.nakshatra ?? 1, 1, 27) &&
    isWhole(owner.moonSign ?? 1, 1, 12) &&
    isWhole(dayPart, 0, 8) &&
    isWhole(tamilDate?.month ?? 1, 1, 12) &&
    isWhole(tamilDate?.day ?? 1, 1, 32) &&
    (backward ?? []).every((body) => LORDS.includes(body))
  );
}

function sameKeys(data: unknown, keys: readonly string[]): boolean {
  if (typeof data !== "object" || data === null) return false;
  return Object.keys(data).sort().join() === [...keys].sort().join();
}

function isText(value: unknown): value is string {
  return typeof value === "string" && value.trim() !== "";
}

function isWhole(value: unknown, least: number, most: number): value is number {
  return Number.isInteger(value) && Number(value) >= least && Number(value) <= most;
}
