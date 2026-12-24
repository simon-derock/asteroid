import type { Where } from "./boards.ts";
import type { Join, Node, PieceNode, WhereNode } from "./nodes.ts";

// Pairs planets with their signs and houses. People write both "Jupiter in the 1st" and
// "1ல் குரு", and leave commas out, so every way to pair is tried and the cheapest wins. When two
// different ways are equally good, both are returned and the user chooses (ASK-004).

/** One statement: these pieces, there. */
export interface Group {
  readonly pieces: readonly PieceNode[];
  /** "Jupiter or Venus in the 11th". */
  readonly eitherPiece: boolean;
  readonly wheres: readonly WhereNode[];
  /** The places are alternatives even when one is a sign and the other a house. */
  readonly eitherWhere: boolean;
  /** கடக லக்னத்தில் குரு says two things: where the Lagnam is, and what is in it. */
  readonly lagnamSign?: WhereNode;
  /** Planets that stand together or opposite each other, with no place named. */
  readonly meet?: "together" | "opposite";
  /** "…, நவாம்சத்தில் மீனத்தில்" goes on about the planet before. */
  readonly goesOn: boolean;
  /** From the first node up to but not including the last, counted in the list of nodes. */
  readonly start: number;
  readonly end: number;
}

interface Way {
  readonly cost: number;
  readonly groups: readonly Group[];
}

const LEFT_OUT = 10;
const LEFT_OUT_BARE = 4;
const LONGEST_LIST = 9;

/** Every cheapest way to read the nodes as groups, but not more than `most`. Usually one. */
export function waysToGroup(nodes: readonly Node[], most: number): readonly (readonly Group[])[] {
  // From the end to the start, so that the best way to read the rest is always known.
  const best: Way[][] = [[{ cost: 0, groups: [] }]];
  for (let from = nodes.length - 1; from >= 0; from -= 1) {
    const rest = (at: number): readonly Way[] => best[nodes.length - at] ?? [];
    const node = nodes[from];
    const skip = node === undefined ? 0 : costOfSkipping(node);
    const ways: Way[] = rest(from + 1).map((way) => ({ ...way, cost: way.cost + skip }));
    for (const { group, cost } of groupsFrom(nodes, from)) {
      for (const way of rest(group.end)) {
        ways.push({ cost: way.cost + cost, groups: [group, ...way.groups] });
      }
    }
    const least = Math.min(...ways.map(({ cost }) => cost));
    best.push(distinct(ways.filter(({ cost }) => cost === least)).slice(0, most));
  }
  return (best[nodes.length] ?? []).map(({ groups }) => groups);
}

function costOfSkipping(node: Node): number {
  if (node.kind === "piece") return LEFT_OUT;
  if (node.kind === "where") return node.bare ? LEFT_OUT_BARE : LEFT_OUT;
  return 0;
}

function distinct(ways: readonly Way[]): Way[] {
  const seen = new Map(ways.map((way) => [JSON.stringify(way.groups.map(meaningOf)), way]));
  return [...seen.values()];
}

const meaningOf = ({ pieces, wheres, lagnamSign, meet, goesOn }: Group) => [
  pieces.map(({ used }) => used),
  wheres.map(({ used }) => used),
  lagnamSign?.used,
  meet,
  goesOn,
];

interface Priced {
  readonly group: Group;
  readonly cost: number;
}

const PLAIN = { eitherPiece: false, eitherWhere: false, goesOn: false, wheres: [] } as const;

function* groupsFrom(nodes: readonly Node[], start: number): Iterable<Priced> {
  for (const pieces of piecesFrom(nodes, start)) {
    const eitherPiece = pieces.joins.includes("or");
    const base = { ...PLAIN, pieces: pieces.list, eitherPiece, start };
    const next = gapAfter(nodes, pieces.end);
    for (const wheres of next.cost < LEFT_OUT ? wheresFrom(nodes, next.at) : []) {
      const eitherWhere = wheres.joins.includes("or");
      const cost = pieces.cost + next.cost + wheres.cost;
      yield { group: { ...base, wheres: wheres.list, eitherWhere, end: wheres.end }, cost };
    }
    yield* lagnamAfter(nodes, next.at, {
      group: { ...base, end: 0 },
      cost: pieces.cost + next.cost,
    });
    yield* meeting(nodes, pieces, { ...base, end: pieces.end });
  }
  for (const wheres of wheresFrom(nodes, start)) {
    const eitherWhere = wheres.joins.includes("or");
    const next = gapAfter(nodes, wheres.end);
    const cost = wheres.cost + next.cost + (interrupts(nodes, start) ? 1 : 0);
    for (const pieces of next.cost < LEFT_OUT ? piecesFrom(nodes, next.at) : []) {
      const eitherPiece = pieces.joins.includes("or");
      const group = { ...PLAIN, wheres: wheres.list, eitherWhere, eitherPiece, start };
      yield { group: { ...group, pieces: pieces.list, end: pieces.end }, cost: cost + pieces.cost };
    }
    if (hasOwnChart(nodes, start, wheres.end)) {
      const group = { ...PLAIN, wheres: wheres.list, eitherWhere, pieces: [], goesOn: true, start };
      yield { group: { ...group, end: wheres.end }, cost: wheres.cost + 1 };
    }
  }
  yield* lagnamBefore(nodes, start);
}

/** In English "in" starts what belongs to the planet before it: "Saturn in Meenam Jupiter …". */
function interrupts(nodes: readonly Node[], at: number): boolean {
  const node = nodes[at];
  return node?.kind === "where" && node.afterIn && nodes[at - 1]?.kind === "piece";
}

const isPlainSign = (node: Node | undefined): node is WhereNode =>
  node?.kind === "where" && node.where.kind === "signs" && !node.inside;
const isLagnam = (node: Node | undefined): node is PieceNode =>
  node?.kind === "piece" && node.piece === "lagnam";

/** The 1st house, named as "the Lagnam". */
const lagnamAsWhere = (node: PieceNode): WhereNode => ({
  kind: "where",
  where: { kind: "houses", houses: [1], from: "lagnam" },
  used: node.used,
  bare: false,
  inside: true,
  afterIn: false,
});

/** குரு கடக லக்னத்தில்: Jupiter is in the Lagnam, and that is Kadagam. */
function* lagnamAfter(nodes: readonly Node[], at: number, before: Priced): Iterable<Priced> {
  const sign = nodes[at];
  const lagnam = nodes[at + 1];
  if (before.cost > 1 || !isPlainSign(sign) || !isLagnam(lagnam)) return;
  const wheres = [lagnamAsWhere(lagnam)];
  yield { group: { ...before.group, wheres, lagnamSign: sign, end: at + 2 }, cost: before.cost };
}

/** கடக லக்னத்தில் குரு. */
function* lagnamBefore(nodes: readonly Node[], start: number): Iterable<Priced> {
  const sign = nodes[start];
  const lagnam = nodes[start + 1];
  if (!isPlainSign(sign) || !isLagnam(lagnam) || !lagnam.asPlace) return;
  for (const pieces of piecesFrom(nodes, start + 2)) {
    const eitherPiece = pieces.joins.includes("or");
    const wheres = [lagnamAsWhere(lagnam)];
    const group = { ...PLAIN, pieces: pieces.list, eitherPiece, wheres, lagnamSign: sign, start };
    yield { group: { ...group, end: pieces.end }, cost: pieces.cost };
  }
}

/** "Jupiter and Venus together", குருவுடன் சுக்கிரன், "Saturn opposite Mars". */
function* meeting(nodes: readonly Node[], pieces: List<PieceNode>, base: Group): Iterable<Priced> {
  const { list, end, cost, joins } = pieces;
  const next = nodes[end];
  const change = next?.kind === "change" ? next.change.is : undefined;
  if (list.length >= 2 && !base.eitherPiece) {
    if (change === "together") yield { group: { ...base, meet: "together", end: end + 1 }, cost };
    else if (joins.includes("with") || pieces.together) {
      yield { group: { ...base, meet: "together" }, cost: cost + 1 };
    }
  }
  const other = nodes[end + 1];
  if (list.length === 1 && change === "opposite" && other?.kind === "piece") {
    yield { group: { ...base, pieces: [...list, other], meet: "opposite", end: end + 2 }, cost };
  }
}

/** "…, நவாம்சத்தில் மீனத்தில்" and "… and Meenam in D9". */
function hasOwnChart(nodes: readonly Node[], start: number, end: number): boolean {
  return [nodes[start - 1], nodes[end]].some(
    (node) => node?.kind === "change" && node.change.is === "chart",
  );
}

interface List<T> {
  readonly list: readonly T[];
  readonly joins: readonly Join[];
  readonly together: boolean;
  readonly end: number;
  readonly cost: number;
}

/** Between a planet and its place only changing words and a dash are free. A comma costs. */
function gapAfter(
  nodes: readonly Node[],
  from: number,
): { readonly at: number; readonly cost: number } {
  let cost = 0;
  let at = from;
  for (; ; at += 1) {
    const node = nodes[at];
    if (node?.kind === "join")
      cost += node.join === "dash" ? 0 : node.join === "comma" ? 3 : LEFT_OUT;
    else if (node?.kind !== "change") return { at, cost };
  }
}

function* piecesFrom(nodes: readonly Node[], start: number): Iterable<List<PieceNode>> {
  yield* listsFrom(nodes, start, (node, at) => {
    if (node.kind !== "piece") return undefined;
    // லக்னத்தில் is a place, unless a sign stands before it: கடக லக்னத்தில்.
    return node.asPlace && !isPlainSign(nodes[at - 1]) ? undefined : { entry: node, cost: 0 };
  });
}

function* wheresFrom(nodes: readonly Node[], start: number): Iterable<List<WhereNode>> {
  yield* listsFrom(nodes, start, (node) => {
    if (node.kind === "where") return { entry: node, cost: node.bare ? 2 : 0 };
    if (!isLagnam(node)) return undefined;
    return { entry: lagnamAsWhere(node), cost: node.asPlace ? 0 : 2 };
  });
}

/** Every list that starts here, from one entry to the longest that joins on. */
function* listsFrom<T extends PieceNode | WhereNode>(
  nodes: readonly Node[],
  start: number,
  read: (node: Node, at: number) => { readonly entry: T; readonly cost: number } | undefined,
): Iterable<List<T>> {
  const list: T[] = [];
  const joins: Join[] = [];
  let together = false;
  let cost = 0;
  for (let at = start; list.length < LONGEST_LIST; ) {
    const node = nodes[at];
    const found = node && read(node, at);
    if (!found) return;
    list.push(found.entry);
    cost += found.cost;
    yield { list: [...list], joins: [...joins], together, end: at + 1, cost };
    const joint = jointAfter(nodes, at, found.entry);
    if (!joint) return;
    joins.push(...joint.joins);
    together ||= joint.together;
    cost += joint.cost ?? costWithoutJoin(found.entry, nodes[joint.at]);
    at = joint.at;
  }
}

/** What stands between two entries of one list. Words such as "both" do not break it. */
function jointAfter(nodes: readonly Node[], from: number, entry: PieceNode | WhereNode) {
  const joins: Join[] = entry.kind === "piece" && entry.joins ? [entry.joins] : [];
  let together = false;
  let cost: number | undefined = joins.length > 0 ? 0 : undefined;
  for (let at = from + 1; ; at += 1) {
    const node = nodes[at];
    if (node?.kind === "join") {
      if (node.join === "stop" || node.join === "dash") return undefined;
      joins.push(node.join);
      cost = node.join === "comma" ? (cost ?? 1) : 0;
    } else if (node?.kind === "change" && isTransparent(node.change.is)) {
      together ||= node.change.is === "together";
    } else return node ? { joins, together, cost, at } : undefined;
  }
}

const isTransparent = (is: string): boolean => is === "each" || is === "together";

/** A sign and a house side by side say one thing twice; two signs without "or" are odd. */
function costWithoutJoin(entry: PieceNode | WhereNode, next: Node | undefined): number {
  if (entry.kind === "piece") return 1;
  const kind = (where: Where) => where.kind;
  return next?.kind === "where" && kind(next.where) !== kind(entry.where) ? 0 : 2;
}
