import type { BoardChart, Wish } from "../present/contract.ts";
import { placementsFor, type Together, type Wanted, type Where } from "./boards.ts";
import { type Group, waysToGroup } from "./groups.ts";
import type { Line } from "./line.ts";
import { type Change, type Node, nodesOf, type PieceNode, type WhereNode } from "./nodes.ts";

/** One statement about the chart, such as "Jupiter in the 1st house". */
export interface Statement {
  /** The items it was read from. */
  readonly used: readonly number[];
  /** Usually one list. "Kadagam or the 5th house" gives two. */
  readonly either: readonly Together[];
}

/** One way to read everything the question says about the chart. */
export interface Arrangement {
  readonly statements: readonly Statement[];
  /** The statements together. More than one list only when the question says "or". */
  readonly either: readonly Together[];
}

/** Nobody can choose from more. */
const MOST_READINGS = 8;
/** Each list gives a board or more, so far fewer than this are ever useful. */
const MOST_LISTS = 256;

/** The words about the chart when there are too many ways to read them. */
export interface TooManyReadings {
  readonly kind: "tooMany";
  readonly used: readonly number[];
}

/** Every reading that makes sense, or an empty list when the question places nothing. */
export function readArrangement(line: Line): readonly Arrangement[] | TooManyReadings {
  const nodes = nodesOf(line);
  const readings = new Map<string, Arrangement>();
  const tooMany = (): TooManyReadings => ({
    kind: "tooMany",
    used: nodes.filter(({ kind }) => kind !== "join").flatMap(({ used }) => used),
  });
  const all = waysToGroup(nodes, MOST_READINGS + 1);
  if (all.length > MOST_READINGS) return tooMany();
  for (const groups of all) {
    if (groups.length === 0) continue;
    const ways = settingsFor(nodes, groups);
    if (!ways) return tooMany();
    for (const settings of ways) {
      const statements = statementsOf(nodes, groups, settings);
      const lists = combined(nodes, groups, statements);
      if (!lists) return tooMany();
      for (const either of lists) readings.set(JSON.stringify(either), { statements, either });
    }
  }
  const found = [...readings.values()];
  if (found.length < 2) return found;
  const possible = found.filter(({ either }) => placementsFor(either).length > 0);
  const left = possible.length > 0 ? possible : found;
  return left.length > MOST_READINGS ? tooMany() : left;
}

/** What the changing words say about one group. */
interface Setting {
  readonly chart?: BoardChart;
  readonly wish?: Wish;
  readonly not?: boolean;
  /** "Jupiter and Venus in 1 and 11": the first in the first, or both in either. */
  readonly inOrder?: boolean;
  readonly used: readonly number[];
}

/** Every way to hang the changing words on the groups, or undefined when there are too many. */
function settingsFor(
  nodes: readonly Node[],
  groups: readonly Group[],
): readonly (readonly Setting[])[] | undefined {
  let ways: readonly (readonly Setting[])[] = [groups.map(() => ({ used: [] }))];
  const changes = nodes.flatMap((node, at) => (node.kind === "change" ? [{ node, at }] : []));
  // What stands inside a group comes first, so that a wider one never replaces it.
  const inside = (at: number) => groups.some(({ start, end }) => at >= start && at < end);
  const ordered = [
    ...changes.filter(({ at }) => inside(at)),
    ...changes.filter(({ at }) => !inside(at)),
  ];
  for (const { node, at } of ordered) {
    const reaches = reachOf(nodes, groups, node.change, at);
    if (reaches.length === 0) continue;
    ways = ways.flatMap((settings) =>
      reaches.map((reach) => withChange(settings, reach, node.change, node.used)),
    );
    if (ways.length > MOST_READINGS) return undefined;
  }
  for (const [index, group] of groups.entries()) {
    if (!canBePaired(group)) continue;
    ways = ways.flatMap((settings) => {
      if (settings[index]?.inOrder !== undefined) return [settings];
      return [true, false].map((inOrder) =>
        settings.map((one, other) => (other === index ? { ...one, inOrder } : one)),
      );
    });
    if (ways.length > MOST_READINGS) return undefined;
  }
  return ways;
}

function withChange(
  settings: readonly Setting[],
  reach: readonly number[],
  change: Change,
  used: readonly number[],
): readonly Setting[] {
  return settings.map((setting, index) => {
    if (!reach.includes(index)) return setting;
    const more = settingOf(change);
    // The first word that says something about a group is the closest one.
    return {
      ...more,
      ...setting,
      used: index === reach[0] ? [...setting.used, ...used] : setting.used,
    };
  });
}

function settingOf(change: Change): Omit<Setting, "used"> {
  switch (change.is) {
    case "chart":
      return { chart: change.chart };
    case "wish":
      return { wish: change.wish };
    case "not":
      return { not: true };
    case "inOrder":
      return { inOrder: true };
    case "each":
      return { inOrder: false };
    case "together":
    case "opposite":
      return {};
  }
}

/**
 * Which groups a changing word speaks about. More than one entry means that people could mean
 * either; no entry means that it hangs in the air, and the user will see it as not understood.
 */
function reachOf(
  nodes: readonly Node[],
  groups: readonly Group[],
  change: Change,
  at: number,
): readonly (readonly number[])[] {
  const between = (from: number, to: number) => joinsBetween(nodes, from, to);
  const linked = (index: number, stops: readonly string[]) => {
    const [one, two] = [groups[index], groups[index + 1]];
    return one && two && !between(one.end, two.start).some((join) => stops.includes(join));
  };
  /** The group and those that follow it without one of these joins in between. */
  const onwards = (index: number, stops: readonly string[]) => {
    const reach = [index];
    for (let one = index; linked(one, stops); one += 1) reach.push(one + 1);
    return reach;
  };
  const backwards = (index: number, stops: readonly string[]) => {
    const reach = [index];
    for (let one = index - 1; one >= 0 && linked(one, stops); one -= 1) reach.push(one);
    return reach;
  };
  const either = (one: readonly number[], other: readonly number[]) =>
    one.length === other.length ? [one] : [one, other];

  const inside = groups.findIndex(({ start, end }) => at >= start && at < end);
  const next = groups.findIndex(({ start }) => start > at);
  const previous = groups.findLastIndex(({ end }) => end <= at);
  const isNext = next >= 0 && between(at + 1, groups[next]?.start ?? 0).length === 0;
  const isPrevious = previous >= 0 && between(groups[previous]?.end ?? 0, at).length === 0;

  if (change.is === "chart") {
    /** Leaves out the groups that have a chart of their own. */
    const free = ([first, ...others]: readonly number[]) => [
      ...(first === undefined ? [] : [first]),
      ...others.filter((index) => !hasChartBeside(nodes, groups, index, at)),
    ];
    if (inside >= 0) return either([inside], free(onwards(inside, ["comma", "stop"])));
    if (isNext && groups[next]?.goesOn) return [[next]];
    if (isPrevious && groups[previous]?.goesOn) return [[previous]];
    if (isNext && isPrevious) return [[previous], free(onwards(next, ["stop"]))];
    if (isNext) return [free(onwards(next, ["stop"]))];
    if (isPrevious) return either([previous], free(backwards(previous, ["stop"])));
    return next >= 0 ? [free(onwards(next, ["stop"]))] : previous >= 0 ? [[previous]] : [];
  }
  if (inside >= 0) return [[inside]];
  if (change.is === "not") {
    // "Avoid Mars in the 7th and Saturn in the 8th" may speak about both.
    if (change.side === "pre") {
      return isNext ? either([next], onwards(next, ["comma", "stop"])) : [];
    }
    return isPrevious ? either([previous], backwards(previous, ["comma", "stop"])) : [];
  }
  if (change.is === "wish") {
    if (change.side === "pre" && isNext) return [onwards(next, ["comma", "stop"])];
    if (isPrevious) return [[previous]];
    if (isNext) return [[next]];
    return next >= 0 ? [onwards(next, ["comma", "stop"])] : previous >= 0 ? [[previous]] : [];
  }
  if (isPrevious) return [[previous]];
  return isNext ? [[next]] : [];
}

/** Whether another chart word than the one at `but` stands in the group or right beside it. */
function hasChartBeside(
  nodes: readonly Node[],
  groups: readonly Group[],
  index: number,
  but: number,
): boolean {
  const group = groups[index];
  if (!group) return false;
  const { start, end } = group;
  return nodes.some((node, at) => {
    if (at === but || node.kind !== "change" || node.change.is !== "chart") return false;
    if (at >= start && at < end) return true;
    const [from, to] = at < start ? [at, start] : [end, at];
    return nodes.slice(from, to).every(({ kind }) => kind === "change");
  });
}

function joinsBetween(nodes: readonly Node[], from: number, to: number): readonly string[] {
  return nodes.slice(from, to).flatMap((node) => (node.kind === "join" ? [node.join] : []));
}

function canBePaired({ pieces, wheres, eitherPiece, eitherWhere }: Group): boolean {
  const kinds = new Set(wheres.map(({ where }) => where.kind));
  const even = pieces.length >= 2 && pieces.length === wheres.length;
  return even && kinds.size === 1 && !eitherPiece && !eitherWhere;
}

function statementsOf(
  nodes: readonly Node[],
  groups: readonly Group[],
  settings: readonly Setting[],
): readonly Statement[] {
  return groups.map((group, index) => {
    const setting = settings[index] ?? { used: [] };
    const pieces = group.goesOn ? piecesBefore(groups, index) : group.pieces;
    const inside = nodes.slice(group.start, group.end).flatMap(({ used }) => used);
    return {
      used: [...new Set([...inside, ...setting.used])].sort((a, b) => a - b),
      either: wishesOf({ ...group, pieces }, setting),
    };
  });
}

function piecesBefore(groups: readonly Group[], index: number): readonly PieceNode[] {
  return groups.slice(0, index).findLast(({ pieces }) => pieces.length > 0)?.pieces ?? [];
}

/** An empty list means that the board has no way to say it. */
function wishesOf(group: Group, setting: Setting): readonly Together[] {
  const { pieces, wheres, eitherPiece, eitherWhere, lagnamSign, meet } = group;
  const { chart = "D1", wish = "must", not = false, inOrder = false } = setting;
  if (pieces.length === 0 || (not && wish === "prefer")) return [];
  const want = (piece: PieceNode, where: Where): Wanted => ({
    piece: piece.piece,
    chart,
    where,
    wish,
    not,
  });
  if (meet) return [meetingOf(pieces, meet, want)];
  const start: Together = lagnamSign
    ? [{ piece: "lagnam", chart, where: lagnamSign.where, wish, not: false }]
    : [];
  if (inOrder && canBePaired(group)) {
    const pairs = pieces.flatMap((piece, at) => {
      const where = wheres[at]?.where;
      return where ? [want(piece, where)] : [];
    });
    return [[...start, ...pairs]];
  }
  const places = merged(wheres);
  // "Not in Kadagam, the 4th house" could deny either of the two.
  if (not && places.length > 1) return [];
  if (eitherWhere && places.length ** pieces.length > MOST_LISTS) return [];
  const each = (piece: PieceNode): readonly Together[] =>
    eitherWhere
      ? places.map((where) => [want(piece, where)])
      : [places.map((where) => want(piece, where))];
  if (eitherPiece && !not) return pieces.flatMap(each).map((wishes) => [...start, ...wishes]);
  return pieces.reduce<readonly Together[]>((all, piece) => crossed(all, each(piece)), [start]);
}

function meetingOf(
  pieces: readonly PieceNode[],
  meet: "together" | "opposite",
  want: (piece: PieceNode, where: Where) => Wanted,
): Together {
  const [first, ...others] = pieces;
  if (!first) return [];
  const houses = meet === "together" ? ([1] as const) : ([7] as const);
  return others.map((piece) => want(piece, { kind: "houses", houses, from: first.piece }));
}

/** Signs become one list of signs, and houses with one start become one list of houses. */
function merged(wheres: readonly WhereNode[]): readonly Where[] {
  const lists = new Map<string, Where>();
  for (const { where } of wheres) {
    const key = where.kind === "signs" ? "signs" : where.from;
    const known = lists.get(key);
    if (where.kind === "signs") {
      const before = known?.kind === "signs" ? known.signs : [];
      lists.set(key, { kind: "signs", signs: [...new Set([...before, ...where.signs])] });
    } else {
      const before = known?.kind === "houses" ? known.houses : [];
      const houses = [...new Set([...before, ...where.houses])];
      lists.set(key, { kind: "houses", houses, from: where.from });
    }
  }
  return [...lists.values()];
}

function allCrossed(parts: readonly (readonly Together[])[]): readonly Together[] | undefined {
  let all: readonly Together[] = [[]];
  for (const part of parts) {
    if (all.length * part.length > MOST_LISTS) return undefined;
    all = crossed(all, part);
  }
  return all;
}

function crossed(all: readonly Together[], more: readonly Together[]): readonly Together[] {
  return all.flatMap((one) => more.map((other) => [...one, ...other]));
}

/**
 * Joins the statements. With both "and" and "or" there are two ways to put the brackets.
 * Undefined when "or" is used so often that the lists get out of hand.
 */
function combined(
  nodes: readonly Node[],
  groups: readonly Group[],
  statements: readonly Statement[],
): readonly (readonly Together[])[] | undefined {
  const said = statements.map(({ either }) => either).map((one) => (one.length > 0 ? one : [[]]));
  const orAfter = groups.map((group, index) => {
    const next = groups[index + 1];
    return next !== undefined && joinsBetween(nodes, group.end, next.start).includes("or");
  });
  if (!orAfter.includes(true)) {
    const all = allCrossed(said);
    return all && [all];
  }
  const runs = (breakAt: (index: number) => boolean) => {
    const lists: (readonly Together[])[][] = [[]];
    for (const [index, one] of said.entries()) {
      lists.at(-1)?.push(one);
      if (index < said.length - 1 && breakAt(index)) lists.push([]);
    }
    return lists;
  };
  const orFirst = allCrossed(runs((index) => !orAfter[index]).map((run) => run.flat()));
  const andFirst = runs((index) => orAfter[index] === true).map(allCrossed);
  if (!orFirst || andFirst.includes(undefined)) return undefined;
  return [orFirst, andFirst.flatMap((lists) => lists ?? [])];
}
