import type { BoardChart, SignNumber, Wish } from "../present/contract.ts";
import type { Where } from "./boards.ts";
import type { Line } from "./line.ts";
import type { HouseNumber, Piece, Side } from "./sense.ts";

// What is left of a question for the chart: planets, the signs and houses they go to, and the
// words that join or change them. `groups.ts` puts these together.

interface Common {
  /** The items this node was read from. */
  readonly used: readonly number[];
}

export type Join = "comma" | "stop" | "dash" | "and" | "or" | "with";

export type Change =
  | { readonly is: "chart"; readonly chart: BoardChart }
  | { readonly is: "not"; readonly side: Side }
  | { readonly is: "wish"; readonly wish: Wish; readonly side: Side }
  | { readonly is: "each" }
  | { readonly is: "inOrder" }
  | { readonly is: "together" }
  | { readonly is: "opposite" };

export interface PieceNode extends Common {
  readonly kind: "piece";
  readonly piece: Piece;
  /** The Lagnam as a place: "in the Lagnam" is the 1st house. */
  readonly asPlace: boolean;
  /** குருவும் and குருவுடன் carry their own "and" and "with". */
  readonly joins?: "and" | "with";
}

export interface WhereNode extends Common {
  readonly kind: "where";
  readonly where: Where;
  /** A number with nothing that says it is a house: "Jupiter 1, Venus 11". */
  readonly bare: boolean;
  /** Has a Tamil "in" ending. மீன லக்னம் has none, so மீன belongs to the Lagnam. */
  readonly inside: boolean;
  /** Comes after an English "in". */
  readonly afterIn: boolean;
}

export type Node =
  | PieceNode
  | WhereNode
  | (Common & { readonly kind: "join"; readonly join: Join })
  | (Common & { readonly kind: "change"; readonly change: Change });

export function nodesOf(line: Line): readonly Node[] {
  const nodes: Node[] = [];
  const seen = new Set<number>();
  for (let at = 0; at < line.items.length; at += 1) {
    if (seen.has(at) || line.isTaken(at)) continue;
    const node = whereAt(line, at) ?? pieceAt(line, at) ?? changeAt(line, at) ?? joinAt(line, at);
    if (!node) continue;
    for (const item of node.used) seen.add(item);
    nodes.push(node);
  }
  return nodes;
}

function pieceAt(line: Line, at: number): Node | undefined {
  const found = line.sense(at, "piece");
  if (!found) return undefined;
  const { piece } = found;
  const isLagnam = piece === "lagnam";
  const counted =
    isLagnam || line.ends(at, "to") || line.ends(at, "from")
      ? countedFrom(line, at, piece)
      : undefined;
  // கடக லக்னத்துக்கு 11ல் also says where the Lagnam is, so the Lagnam stays a piece of its own.
  const named = line.sense(line.before(at), "sign") !== undefined;
  if (counted && !named) return counted;
  const asPlace = isLagnam && (line.ends(at, "in") || isAfterIn(line, at));
  const joins = line.ends(at, "with") ? "with" : line.ends(at, "and") ? "and" : undefined;
  return { kind: "piece", piece, asPlace, used: [at], ...(joins ? { joins } : {}) };
}

/** சந்திரனுக்கு 7ல், லக்னத்திலிருந்து 11ல், லக்ன கேந்திரத்தில். */
function countedFrom(line: Line, at: number, piece: Piece): WhereNode | undefined {
  const next = line.after(at);
  const from = line.link(next, "from", "post");
  const houses = houseAt(line, from ? line.after(next) : next);
  if (!houses) return undefined;
  const said = from || line.ends(at, "to") || line.ends(at, "from");
  const isGroup = line.items[at]?.endings.length === 0 && houses.bare === false && houses.many;
  if (!said && !isGroup) return undefined;
  const { where, used } = houses;
  return {
    ...whereNode(where.houses, piece, [at, ...(from ? [next] : []), ...used]),
    inside: true,
    afterIn: false,
    bare: false,
  };
}

const whereNode = (houses: readonly HouseNumber[], from: Piece, used: readonly number[]) =>
  ({ kind: "where", where: { kind: "houses", houses, from }, used }) as const;

function whereAt(line: Line, at: number): Node | undefined {
  return signAt(line, at) ?? houseWithStartAt(line, at);
}

function signAt(line: Line, at: number): WhereNode | undefined {
  // "ராசி மீனம்" and "மீன ராசி" both name a sign, but ராசியில் alone is the first chart.
  const wordFirst = line.sense(at, "signWord") && !line.ends(at, "in") ? line.after(at) : at;
  const found = line.sense(wordFirst, "sign");
  if (!found) return undefined;
  const next = line.after(wordFirst);
  const word = line.sense(next, "signWord") ? next : undefined;
  const last = word ?? wordFirst;
  const used = [
    ...(wordFirst === at ? [] : [at]),
    wordFirst,
    ...(word === undefined ? [] : [word]),
  ];
  const signs: readonly SignNumber[] = [found.sign];
  return {
    kind: "where",
    where: { kind: "signs", signs },
    bare: false,
    inside: line.ends(last, "in"),
    afterIn: isAfterIn(line, at),
    used,
  };
}

/** A house, with the piece it is counted from when English names it after: "7th from the Moon". */
function houseWithStartAt(line: Line, at: number): WhereNode | undefined {
  const house = houseAt(line, at);
  if (!house) return undefined;
  const { where, bare, used } = house;
  const plain = { bare, inside: line.ends(used.at(-1) ?? at, "in"), afterIn: isAfterIn(line, at) };
  const link = line.after(Math.max(...used));
  const says = line.link(link, "from", "pre") || line.link(link, "to", "pre");
  const start = says ? line.sense(line.after(link), "piece") : undefined;
  if (!start) return { ...whereNode(where.houses, "lagnam", used), ...plain };
  const all = [...used, link, line.after(link)];
  return { ...whereNode(where.houses, start.piece, all), ...plain, bare: false };
}

function houseAt(line: Line, at: number) {
  const group = line.sense(at, "houses");
  if (group) {
    const next = line.after(at);
    const used = line.sense(next, "houseWord") ? [at, next] : [at];
    return { where: { houses: group.houses }, used, bare: false, many: true };
  }
  const wordFirst = line.sense(at, "houseWord") ? line.after(at) : at;
  const number = line.sense(wordFirst, "number");
  if (!number || number.value < 1 || number.value > 12) return undefined;
  const next = line.after(wordFirst);
  const word = line.sense(next, "houseWord") !== undefined;
  // முதல் is "first" only before a house: otherwise it is "from".
  if (line.sense(wordFirst, "link") && !word) return undefined;
  if (line.sense(next, "unit") ?? line.sense(next, "clockWord")) return undefined;
  if (line.sense(next, "beyond")?.what === "degree") return undefined;
  const marked =
    word ||
    wordFirst !== at ||
    line.ends(wordFirst, "in") ||
    line.ends(wordFirst, "ordinal") ||
    isAfterIn(line, wordFirst);
  const lead = wordFirst === at ? [] : [at];
  const range = marked ? houseRange(line, wordFirst, number.value) : undefined;
  if (range) return { ...range, used: [...lead, ...range.used], bare: false, many: false };
  const used = [...lead, wordFirst, ...(word ? [next] : [])];
  const houses: readonly HouseNumber[] = [number.value as HouseNumber];
  return { where: { houses }, used, bare: !marked, many: false };
}

/** "Houses 5 to 9". Hours are read first, so only houses are left here. */
function houseRange(line: Line, at: number, first: number) {
  const joint = line.after(at);
  if (!line.link(joint, "to", "pre") && line.mark(joint) !== "dash") return undefined;
  const lastAt = line.after(joint);
  const last = line.sense(lastAt, "number")?.value ?? 0;
  if (last <= first || last > 12) return undefined;
  const houses = Array.from(
    { length: last - first + 1 },
    (_, step) => (first + step) as HouseNumber,
  );
  const word = line.after(lastAt);
  const used = [at, joint, lastAt, ...(line.sense(word, "houseWord") ? [word] : [])];
  return { where: { houses }, used };
}

const isAfterIn = (line: Line, at: number): boolean => line.link(line.before(at), "in", "pre");

function changeAt(line: Line, at: number): Node | undefined {
  const chart = line.sense(at, "chart");
  const used = [at];
  if (chart) return { kind: "change", change: chart, used };
  // Only in "ராசியில்" and "in the rasi" is it the chart.
  if (line.sense(at, "signWord") && (line.ends(at, "in") || isAfterIn(line, at))) {
    return { kind: "change", change: { is: "chart", chart: "D1" }, used };
  }
  const change =
    line.sense(at, "not") ??
    line.sense(at, "wish") ??
    line.sense(at, "each") ??
    line.sense(at, "inOrder") ??
    line.sense(at, "together") ??
    line.sense(at, "opposite");
  return change && { kind: "change", change, used };
}

function joinAt(line: Line, at: number): Node | undefined {
  // "Jupiter aspects the Lagnam" does not put Jupiter there.
  if (line.sense(at, "beyond")?.what === "aspect")
    return { kind: "join", join: "stop", used: [at] };
  const mark = line.mark(at);
  const link = (["and", "or", "with"] as const).find((one) => line.link(at, one));
  const join = mark ?? link;
  return join && { kind: "join", join, used: [at] };
}
