import { type Condition, LIMB_VALUES, LIMBS, LONGEST_MONTH, POINTS } from "./condition.ts";
import type { Arrangement, MonthDay } from "./moment.ts";
import type { Owner } from "./owner.ts";
import { join, type Parsed, Reader, readCondition } from "./parse.ts";

// A rule is data (RULE-001): a condition, where it comes from, and examples that prove it.

const EFFECTS = ["supports", "weakens", "neutral"] as const;
/** What a match means. Only support may be shown to users (POS-001); the rest orders results. */
export type Effect = (typeof EFFECTS)[number];

/** Text in Tamil and in English. */
interface InBoth {
  readonly ta: string;
  readonly en: string;
}

interface RuleBase {
  /** Permanent, such as `yoga.gajakesari.a`. */
  readonly id: string;
  readonly name: InBoth;
  readonly source: {
    readonly text: string;
    readonly verse: string;
    /** The scanned page. */
    readonly link?: string;
  };
  /** Which reading this is. Sources that disagree become separate rules (RULE-006). */
  readonly variant: string;
  readonly effect: Effect;
  /** What it says, in our own words. */
  readonly explanation?: InBoth;
  readonly when: Condition;
  /** Doubts for the reviewer, and what the verse asks for that a condition cannot test. */
  readonly notes: readonly string[];
  readonly examples: readonly Example[];
}

export interface DraftRule extends RuleBase {
  readonly status: "draft";
}

export interface ApprovedRule extends RuleBase {
  readonly status: "approved";
  /** The astrologer who approved it. */
  readonly approvedBy: string;
  readonly explanation: InBoth;
}

export type Rule = DraftRule | ApprovedRule;

/** An invented arrangement and the answer it must give (RULE-004). See `checkExamples`. */
export interface Example extends Arrangement {
  readonly holds: boolean;
}

const ID = /^[a-z0-9]+(?:[.-][a-z0-9]+)+$/;
/** Allowed while a rule is a draft, never once it is approved. */
const UNSETTLED_VERSE = /^(?:unknown|to be confirmed)$/i;
const EXAMPLE_KEYS = ["limbs", "backward", "owner", "dayPart", "tamilDate"];
const RULE_KEYS = ["id", "name", "source", "variant", "effect", "status", "when", "examples"];

export function parseRule(data: unknown): Parsed<Rule> {
  const reader = new Reader();
  return reader.finish(readRule(reader, data, ""));
}

/** Checks a whole rulebook. Ids are unique, and rules that share a name differ in variant. */
export function parseRulebook(data: unknown): Parsed<readonly Rule[]> {
  const reader = new Reader();
  if (!Array.isArray(data)) {
    reader.reject("", "expected a list of rules");
    return reader.finish<readonly Rule[]>(undefined);
  }
  const rules = data.map((item, index) => {
    // The limit on the number of conditions is for each rule, not for the book.
    reader.conditions = 0;
    return readRule(reader, item, `[${index}]`);
  });
  const ids = new Map<string, number>();
  const readings = new Map<string, number>();
  rules.forEach((rule, index) => {
    if (rule === undefined) return;
    claim(reader, ids, rule.id, index, "id", "has the same id as");
    const reading = `${rule.name.en}\n${rule.variant}`;
    claim(reader, readings, reading, index, "variant", "has the same name and variant as");
  });
  return reader.finish(rules.filter((rule) => rule !== undefined));
}

/** The only way to rules that users may see. Its type leaves no room for a draft (RULE-005). */
export function rulesForUsers(rules: readonly Rule[]): readonly ApprovedRule[] {
  return rules.filter((rule) => rule.status === "approved");
}

function claim(
  reader: Reader,
  taken: Map<string, number>,
  value: string,
  index: number,
  key: string,
  problem: string,
): void {
  const earlier = taken.get(value);
  if (earlier === undefined) taken.set(value, index);
  else reader.reject(`[${index}].${key}`, `${problem} [${earlier}]`);
}

function readRule(reader: Reader, data: unknown, path: string): Rule | undefined {
  const at = (key: string): string => join(path, key);
  const fields = reader.record(data, path, RULE_KEYS, ["approvedBy", "explanation", "notes"]);
  if (fields === undefined) return undefined;
  const id = reader.text(fields.id, at("id"));
  if (id !== undefined && !ID.test(id)) {
    reader.reject(at("id"), "expected lower-case parts joined by dots, such as yoga.gajakesari.a");
  }
  const name = readTexts(reader, fields.name, at("name"), ["ta", "en"]);
  const source = readTexts(reader, fields.source, at("source"), ["text", "verse"], ["link"]);
  if (source?.link !== undefined && !source.link.startsWith("https://")) {
    reader.reject(at("source.link"), "expected an https address");
  }
  const variant = reader.text(fields.variant, at("variant"));
  const effect = reader.oneOf(fields.effect, at("effect"), EFFECTS);
  const explanation =
    fields.explanation === undefined
      ? undefined
      : readTexts(reader, fields.explanation, at("explanation"), ["ta", "en"]);
  const when = readCondition(reader, fields.when, at("when"));
  const notes = reader.list(
    fields.notes ?? [],
    at("notes"),
    (item, where) => reader.text(item, where),
    0,
  );
  const examples = reader.list(fields.examples, at("examples"), (item, where) =>
    readExample(reader, item, where),
  );
  const status = reader.oneOf(fields.status, at("status"), ["draft", "approved"]);
  if (!id || !name || !source || !variant || !effect || !when || !notes || !examples || !status) {
    return undefined;
  }
  const draft: DraftRule = {
    id,
    name,
    source,
    variant,
    effect,
    ...(explanation === undefined ? {} : { explanation }),
    when,
    notes,
    examples,
    status: "draft",
  };
  if (status === "approved") return approve(reader, draft, fields.approvedBy, at);
  if (fields.approvedBy === undefined) return draft;
  return reader.reject(at("approvedBy"), "a draft has no approver");
}

/** What a draft may still leave open, an approved rule may not (RULE-005). */
function approve(
  reader: Reader,
  draft: DraftRule,
  approvedBy: unknown,
  at: (key: string) => string,
): ApprovedRule | undefined {
  const approver = reader.text(approvedBy, at("approvedBy"));
  const { explanation, notes, source } = draft;
  if (UNSETTLED_VERSE.test(source.verse)) {
    reader.reject(at("source.verse"), "an approved rule needs its verse");
  }
  if (notes.length > 0) reader.reject(at("notes"), "an approved rule has no open notes");
  if (explanation === undefined) {
    return reader.reject(at("explanation"), "an approved rule needs one");
  }
  return approver ? { ...draft, explanation, status: "approved", approvedBy: approver } : undefined;
}

function readTexts<Key extends string, Extra extends string = never>(
  reader: Reader,
  data: unknown,
  path: string,
  keys: readonly Key[],
  optional: readonly Extra[] = [],
): Readonly<Record<Key, string> & Partial<Record<Extra, string>>> | undefined {
  const fields = reader.record(data, path, keys, optional);
  if (fields === undefined) return undefined;
  const given = [...keys, ...optional.filter((key) => fields[key] !== undefined)];
  const texts = given.map((key) => [key, reader.text(fields[key], join(path, key))] as const);
  if (texts.some(([, text]) => text === undefined)) return undefined;
  return Object.fromEntries(texts) as Record<Key, string> & Partial<Record<Extra, string>>;
}

function readExample(reader: Reader, data: unknown, path: string): Example | undefined {
  const fields = reader.record(data, path, ["holds", "longitudes"], EXAMPLE_KEYS);
  if (fields === undefined) return undefined;
  const { holds } = fields;
  if (typeof holds !== "boolean") reader.reject(join(path, "holds"), "expected true or false");
  const longitude = (item: unknown, where: string) => reader.longitude(item, where);
  const longitudes = readNumbers(
    reader,
    fields.longitudes,
    join(path, "longitudes"),
    POINTS,
    longitude,
  );
  const limbs =
    fields.limbs === undefined
      ? undefined
      : readNumbers(reader, fields.limbs, join(path, "limbs"), LIMBS, (item, where, limb) =>
          reader.whole(item, where, 1, LIMB_VALUES[limb]),
        );
  const backward =
    fields.backward === undefined
      ? undefined
      : reader.list(fields.backward, join(path, "backward"), (item, where) =>
          reader.body(item, where),
        );
  const owner = fields.owner === undefined ? undefined : readOwner(reader, fields.owner, path);
  const dayPart =
    fields.dayPart === undefined
      ? undefined
      : reader.whole(fields.dayPart, join(path, "dayPart"), 0, 8);
  const tamilDate =
    fields.tamilDate === undefined
      ? undefined
      : readDate(reader, fields.tamilDate, join(path, "tamilDate"));
  if (typeof holds !== "boolean" || longitudes === undefined) return undefined;
  return {
    holds,
    longitudes,
    ...(limbs === undefined ? {} : { limbs }),
    ...(backward === undefined ? {} : { backward }),
    ...(owner === undefined ? {} : { owner }),
    ...(dayPart === undefined ? {} : { dayPart }),
    ...(tamilDate === undefined ? {} : { tamilDate }),
  };
}

function readOwner(reader: Reader, data: unknown, example: string): Owner | undefined {
  const last = { nakshatra: 27, moonSign: 12 } as const;
  return readNumbers(
    reader,
    data,
    join(example, "owner"),
    ["nakshatra", "moonSign"],
    (item, where, key) => reader.whole(item, where, 1, last[key]),
  ) as Owner | undefined;
}

function readDate(reader: Reader, data: unknown, path: string): MonthDay | undefined {
  const fields = reader.record(data, path, ["month", "day"]);
  if (fields === undefined) return undefined;
  const month = reader.whole(fields.month, join(path, "month"), 1, 12);
  const day = reader.whole(fields.day, join(path, "day"), 1, LONGEST_MONTH);
  return month && day ? { month, day } : undefined;
}

/** Reads the keys that are present. The rest stay out of the result. */
function readNumbers<Key extends string, Value extends number>(
  reader: Reader,
  data: unknown,
  path: string,
  keys: readonly Key[],
  read: (item: unknown, path: string, key: Key) => Value | undefined,
): Readonly<Partial<Record<Key, Value>>> | undefined {
  const fields = reader.record(data, path, [], keys);
  if (fields === undefined) return undefined;
  const found: Partial<Record<Key, Value>> = {};
  for (const key of keys) {
    if (!Object.hasOwn(fields, key)) continue;
    const value = read(fields[key], join(path, key), key);
    if (value !== undefined) found[key] = value;
  }
  return found;
}
