import { type Condition, LIMB_VALUES, LIMBS, POINTS } from "./condition.ts";
import type { Arrangement } from "./moment.ts";
import { join, type Parsed, Reader, readCondition } from "./parse.ts";

// A rule is data (RULE-001): a condition, where it comes from, and examples that prove it.

const EFFECTS = ["supports", "weakens", "neutral"] as const;
/** What a match means. Only support may be shown to users (POS-001); the rest orders results. */
export type Effect = (typeof EFFECTS)[number];

interface RuleBase {
  /** Permanent, such as `yoga.gajakesari.a`. */
  readonly id: string;
  readonly name: { readonly ta: string; readonly en: string };
  readonly source: { readonly text: string; readonly verse: string };
  /** Which reading this is. Sources that disagree become separate rules (RULE-006). */
  readonly variant: string;
  readonly effect: Effect;
  readonly when: Condition;
  readonly examples: readonly Example[];
}

export interface DraftRule extends RuleBase {
  readonly status: "draft";
}

export interface ApprovedRule extends RuleBase {
  readonly status: "approved";
  /** The astrologer who approved it. */
  readonly approvedBy: string;
}

export type Rule = DraftRule | ApprovedRule;

/** An invented arrangement and the answer it must give (RULE-004). See `checkExamples`. */
export interface Example extends Arrangement {
  readonly holds: boolean;
}

const ID = /^[a-z0-9]+(?:[.-][a-z0-9]+)+$/;
/** Allowed while a rule is a draft, never once it is approved. */
const UNSETTLED_VERSE = /^(?:unknown|to be confirmed)$/i;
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
  const fields = reader.record(data, path, RULE_KEYS, ["approvedBy"]);
  if (fields === undefined) return undefined;
  const id = reader.text(fields.id, at("id"));
  if (id !== undefined && !ID.test(id)) {
    reader.reject(at("id"), "expected lower-case parts joined by dots, such as yoga.gajakesari.a");
  }
  const name = readTexts(reader, fields.name, at("name"), ["ta", "en"]);
  const source = readTexts(reader, fields.source, at("source"), ["text", "verse"]);
  const variant = reader.text(fields.variant, at("variant"));
  const effect = reader.oneOf(fields.effect, at("effect"), EFFECTS);
  const when = readCondition(reader, fields.when, at("when"));
  const examples = reader.list(fields.examples, at("examples"), (item, where) =>
    readExample(reader, item, where),
  );
  const status = reader.oneOf(fields.status, at("status"), ["draft", "approved"]);
  const approval = readApproval(reader, status, fields.approvedBy, source?.verse, at);
  if (!id || !name || !source || !variant || !effect || !when || !examples || !approval)
    return undefined;
  return { id, name, source, variant, effect, when, examples, ...approval };
}

function readApproval(
  reader: Reader,
  status: Rule["status"] | undefined,
  approvedBy: unknown,
  verse: string | undefined,
  at: (key: string) => string,
): Pick<DraftRule, "status"> | Pick<ApprovedRule, "status" | "approvedBy"> | undefined {
  if (status === undefined) return undefined;
  if (status === "draft") {
    if (approvedBy === undefined) return { status };
    return reader.reject(at("approvedBy"), "a draft has no approver");
  }
  if (verse !== undefined && UNSETTLED_VERSE.test(verse)) {
    reader.reject(at("source.verse"), "an approved rule needs its verse");
  }
  const approver = reader.text(approvedBy, at("approvedBy"));
  return approver === undefined ? undefined : { status, approvedBy: approver };
}

function readTexts<Key extends string>(
  reader: Reader,
  data: unknown,
  path: string,
  keys: readonly Key[],
): Readonly<Record<Key, string>> | undefined {
  const fields = reader.record(data, path, keys);
  if (fields === undefined) return undefined;
  const texts = keys.map((key) => [key, reader.text(fields[key], join(path, key))] as const);
  if (texts.some(([, text]) => text === undefined)) return undefined;
  return Object.fromEntries(texts) as Record<Key, string>;
}

function readExample(reader: Reader, data: unknown, path: string): Example | undefined {
  const fields = reader.record(data, path, ["holds", "longitudes"], ["limbs"]);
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
  if (typeof holds !== "boolean" || longitudes === undefined) return undefined;
  return {
    holds,
    longitudes,
    ...(limbs === undefined ? {} : { limbs }),
  };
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
