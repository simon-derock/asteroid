import { BODIES, type Body } from "../ephemeris/sky.ts";
import { FULL_CIRCLE_MAS, type House, type Mas, type Sign } from "../units/angle.ts";
import {
  CHARTS,
  type Condition,
  DIGNITIES,
  isLord,
  LIMB_VALUES,
  LIMBS,
  LONGEST_MONTH,
  type LordOf,
  POINTS,
  REFERENCES,
} from "./condition.ts";
import { ASPECTS, EXALTATION, signsOwnedBy, sunLimitOf } from "./tables.ts";

// Rule files and shared boards are untrusted. Everything is checked here, once, and every
// problem is reported with its path, so an author can fix a rule in one pass.

export interface Problem {
  /** Where it is, such as `when.of[1].signs[0]`. Empty for the whole value. */
  readonly path: string;
  readonly message: string;
}

export type Parsed<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly problems: readonly Problem[] };

/** Deeper than any real rule. It keeps a hostile file from exhausting the stack. */
const MAX_DEPTH = 16;
/** Counts every condition, nested ones included. */
const MAX_CONDITIONS = 256;

export function parseCondition(data: unknown): Parsed<Condition> {
  const reader = new Reader();
  return reader.finish(readCondition(reader, data, ""));
}

/** Collects problems and reads on, putting `undefined` where a value could not be read. */
export class Reader {
  readonly problems: Problem[] = [];
  conditions = 0;

  finish<T>(value: T | undefined): Parsed<T> {
    return this.problems.length === 0 && value !== undefined
      ? { ok: true, value }
      : { ok: false, problems: this.problems };
  }

  reject(path: string, message: string): undefined {
    this.problems.push({ path, message });
    return undefined;
  }

  /** An object with exactly these keys. A misspelt key is an error, not a silent default. */
  record(
    data: unknown,
    path: string,
    required: readonly string[],
    optional: readonly string[] = [],
  ): Readonly<Record<string, unknown>> | undefined {
    if (!isObject(data)) return this.reject(path, `expected an object, got ${show(data)}`);
    let complete = true;
    for (const key of Object.keys(data)) {
      if (required.includes(key) || optional.includes(key)) continue;
      this.reject(
        join(path, key),
        `unknown key; expected ${[...required, ...optional].join(", ")}`,
      );
    }
    for (const key of required) {
      if (Object.hasOwn(data, key)) continue;
      this.reject(join(path, key), "missing");
      complete = false;
    }
    return complete ? data : undefined;
  }

  text(data: unknown, path: string): string | undefined {
    if (typeof data === "string" && data.trim() !== "") return data;
    return this.reject(path, `expected text, got ${show(data)}`);
  }

  oneOf<T extends string>(data: unknown, path: string, allowed: readonly T[]): T | undefined {
    const found = allowed.find((item) => item === data);
    return found ?? this.reject(path, `expected one of ${allowed.join(", ")}, got ${show(data)}`);
  }

  whole(data: unknown, path: string, least: number, most: number): number | undefined {
    if (Number.isInteger(data) && (data as number) >= least && (data as number) <= most) {
      return data as number;
    }
    return this.reject(path, `expected a whole number from ${least} to ${most}, got ${show(data)}`);
  }

  /** At least `least` items, and none of them twice. */
  list<T>(
    data: unknown,
    path: string,
    read: (item: unknown, path: string) => T | undefined,
    least = 1,
  ): readonly T[] | undefined {
    if (!Array.isArray(data)) return this.reject(path, `expected a list, got ${show(data)}`);
    if (data.length < least) return this.reject(path, `expected at least ${least} item(s)`);
    const items: T[] = [];
    data.forEach((item, index) => {
      const value = read(item, `${path}[${index}]`);
      if (value === undefined) return;
      if (typeof value !== "object" && items.includes(value)) {
        this.reject(`${path}[${index}]`, `${show(value)} is listed twice`);
      } else items.push(value);
    });
    return items.length === data.length ? items : undefined;
  }

  body(data: unknown, path: string): Body | undefined {
    return this.oneOf(data, path, BODIES);
  }

  /** A planet, or `{ lordOf: house }`. */
  named(data: unknown, path: string): Body | LordOf | undefined {
    if (!isObject(data)) return this.body(data, path);
    const fields = this.record(data, path, ["lordOf"]);
    const lordOf = fields && this.whole(fields.lordOf, join(path, "lordOf"), 1, 12);
    return lordOf === undefined ? undefined : { lordOf: lordOf as House };
  }

  longitude(data: unknown, path: string): Mas | undefined {
    return this.whole(data, path, 0, FULL_CIRCLE_MAS - 1) as Mas | undefined;
  }
}

const REQUIRED_KEYS: Readonly<Record<Condition["kind"], readonly string[]>> = {
  all: ["of"],
  any: ["of"],
  not: ["of"],
  atLeast: ["count", "of"],
  inSign: ["body", "chart", "signs"],
  inHouse: ["body", "from", "houses"],
  together: ["bodies"],
  aspects: ["from", "to"],
  ownsHouse: ["body", "houses"],
  dignity: ["body", "oneOf"],
  clearOfSun: ["body"],
  panchangam: ["limb", "oneOf"],
  starCount: ["oneOf"],
  dayPart: ["oneOf"],
  tamilDate: ["month", "days"],
};
const KINDS = Object.keys(REQUIRED_KEYS) as readonly Condition["kind"][];

export function readCondition(
  reader: Reader,
  data: unknown,
  path: string,
  depth = 1,
): Condition | undefined {
  if (depth > MAX_DEPTH) return reader.reject(path, `nested deeper than ${MAX_DEPTH}`);
  reader.conditions += 1;
  if (reader.conditions === MAX_CONDITIONS + 1) {
    return reader.reject(path, `more than ${MAX_CONDITIONS} conditions`);
  }
  if (reader.conditions > MAX_CONDITIONS) return undefined;
  if (!isObject(data)) return reader.reject(path, `expected a condition, got ${show(data)}`);
  const kind = reader.oneOf(data.kind, join(path, "kind"), KINDS);
  if (kind === undefined) return undefined;
  const fields = reader.record(
    data,
    path,
    ["kind", ...REQUIRED_KEYS[kind]],
    kind === "aspects" ? ["by"] : [],
  );
  return fields && readFields(reader, kind, fields, path, depth);
}

function readFields(
  reader: Reader,
  kind: Condition["kind"],
  fields: Readonly<Record<string, unknown>>,
  path: string,
  depth: number,
): Condition | undefined {
  const at = (key: string): string => join(path, key);
  const part = (item: unknown, where: string) => readCondition(reader, item, where, depth + 1);
  const numbers = (key: string, last: number) =>
    reader.list(fields[key], at(key), (item, where) => reader.whole(item, where, 1, last));
  const houses = (key: string) => numbers(key, 12) as readonly House[] | undefined;
  switch (kind) {
    case "all":
    case "any": {
      const of = reader.list(fields.of, at("of"), part);
      return of && { kind, of };
    }
    case "not": {
      const of = part(fields.of, at("of"));
      return of && { kind, of };
    }
    case "atLeast": {
      const of = reader.list(fields.of, at("of"), part);
      const most = Array.isArray(fields.of) ? Math.max(fields.of.length, 1) : MAX_CONDITIONS;
      const count = reader.whole(fields.count, at("count"), 1, most);
      return of && count !== undefined ? { kind, count, of } : undefined;
    }
    case "inSign": {
      const body = isObject(fields.body)
        ? reader.named(fields.body, at("body"))
        : reader.oneOf(fields.body, at("body"), POINTS);
      const chart = reader.oneOf(fields.chart, at("chart"), CHARTS);
      const signs = numbers("signs", 12) as readonly Sign[] | undefined;
      return body && chart && signs && { kind, body, chart, signs };
    }
    case "inHouse": {
      const body = reader.named(fields.body, at("body"));
      const from = reader.oneOf(fields.from, at("from"), REFERENCES);
      const list = houses("houses");
      if (body && body === from) {
        return reader.reject(at("from"), `${String(body)} is always in house 1 from itself`);
      }
      return body && from && list && { kind, body, from, houses: list };
    }
    case "together": {
      const bodies = reader.list(
        fields.bodies,
        at("bodies"),
        (b, where) => reader.named(b, where),
        2,
      );
      if (bodies?.includes("rahu") && bodies.includes("ketu")) {
        return reader.reject(at("bodies"), "rahu and ketu are always opposite, never together");
      }
      const lords = bodies?.filter(isLord).map(({ lordOf }) => lordOf) ?? [];
      if (new Set(lords).size < lords.length) {
        return reader.reject(at("bodies"), "one lord is named twice");
      }
      return bodies && { kind, bodies };
    }
    case "aspects":
      return readAspects(reader, fields, at);
    case "ownsHouse": {
      const body = reader.named(fields.body, at("body"));
      const list = houses("houses");
      if (body && !isLord(body) && signsOwnedBy(body).length === 0) {
        return reader.reject(at("body"), `${body} rules no sign`);
      }
      return body && list && { kind, body, houses: list };
    }
    case "dignity": {
      const body = reader.named(fields.body, at("body"));
      const oneOf = reader.list(fields.oneOf, at("oneOf"), (item, where) =>
        reader.oneOf(item, where, DIGNITIES),
      );
      if (body && !isLord(body) && EXALTATION.values[body] === undefined) {
        return reader.reject(at("body"), `${body} has no agreed dignity`);
      }
      return body && oneOf && { kind, body, oneOf };
    }
    case "clearOfSun": {
      const body = reader.named(fields.body, at("body"));
      if (body && !isLord(body) && sunLimitOf(body) === undefined) {
        return reader.reject(at("body"), `${body} has no limit from the Sun`);
      }
      return body && { kind, body };
    }
    case "panchangam": {
      const limb = reader.oneOf(fields.limb, at("limb"), LIMBS);
      const last = limb === undefined ? 60 : LIMB_VALUES[limb];
      const oneOf = numbers("oneOf", last);
      return limb && oneOf && { kind, limb, oneOf };
    }
    case "starCount":
    case "dayPart": {
      const oneOf = numbers("oneOf", kind === "dayPart" ? 8 : 27);
      return oneOf && { kind, oneOf };
    }
    case "tamilDate": {
      const month = reader.whole(fields.month, at("month"), 1, 12);
      const days = numbers("days", LONGEST_MONTH);
      return month !== undefined && days ? { kind, month, days } : undefined;
    }
  }
}

function readAspects(
  reader: Reader,
  fields: Readonly<Record<string, unknown>>,
  at: (key: string) => string,
): Condition | undefined {
  const from = reader.named(fields.from, at("from"));
  const to =
    typeof fields.to === "number"
      ? (reader.whole(fields.to, at("to"), 1, 12) as House | undefined)
      : reader.named(fields.to, at("to"));
  if (from && to && JSON.stringify(from) === JSON.stringify(to)) {
    return reader.reject(at("to"), `${isLord(from) ? "a lord" : from} does not aspect itself`);
  }
  if (!Object.hasOwn(fields, "by")) return from && to && { kind: "aspects", from, to };
  // Any planet that rules a house may stand for a lord.
  const cast = isLord(from)
    ? Object.values(ASPECTS.values).flat()
    : from === undefined
      ? []
      : ASPECTS.values[from];
  const by = reader.list(fields.by, at("by"), (item, where) => {
    const aspect = reader.whole(item, where, 1, 12) as House | undefined;
    if (!from || !aspect || cast.includes(aspect)) return aspect;
    const who = isLord(from) ? "no planet" : from;
    return reader.reject(
      where,
      `${who} has ${isLord(from) ? "an" : "no"} aspect on house ${aspect}`,
    );
  });
  return from && to && by && { kind: "aspects", from, to, by };
}

export function join(path: string, key: string): string {
  return path === "" ? key : `${path}.${key}`;
}

function isObject(data: unknown): data is Readonly<Record<string, unknown>> {
  return typeof data === "object" && data !== null && !Array.isArray(data);
}

/** Short and safe to print, whatever the input was. */
function show(data: unknown): string {
  if (Array.isArray(data)) return "a list";
  if (typeof data === "object" && data !== null) return "an object";
  const text = typeof data === "string" ? JSON.stringify(data) : String(data);
  return text.length > 40 ? `${text.slice(0, 40)}…` : text;
}
