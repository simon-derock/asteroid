import type { Ending } from "./endings.ts";
import type { Item } from "./items.ts";
import type { Link, Sense } from "./sense.ts";

type Kind = Sense["is"];
type SenseOf<K extends Kind> = Extract<Sense, { is: K }>;

/** Words that change nothing may stand between two that belong together, but not many. */
const MOST_SKIPPED = 2;

/** The items of a question while the parts of the grammar take what they understand. */
export class Line {
  /** The whole question as typed. */
  readonly text: string;
  readonly #items: Item[];
  readonly #taken = new Set<number>();

  constructor(text: string, items: readonly Item[]) {
    this.text = text;
    this.#items = [...items];
  }

  get items(): readonly Item[] {
    return this.#items;
  }

  /** Keeps one meaning of a word that has several, once it is clear which one is meant. */
  settle(at: number, kind: Kind): void {
    const item = this.#items[at];
    if (item) this.#items[at] = { ...item, senses: item.senses.filter(({ is }) => is === kind) };
  }

  /** What the item means as a `kind`, unless another part of the grammar has taken it. */
  sense<K extends Kind>(at: number, kind: K): SenseOf<K> | undefined {
    if (this.#taken.has(at)) return undefined;
    return this.items[at]?.senses.find((sense): sense is SenseOf<K> => sense.is === kind);
  }

  link(at: number, link: Link, side?: "pre" | "post"): boolean {
    if (this.#taken.has(at)) return false;
    const senses = this.items[at]?.senses ?? [];
    return senses.some(
      (sense) => sense.is === "link" && sense.link === link && (side ?? sense.side) === sense.side,
    );
  }

  mark(at: number): "comma" | "stop" | "dash" | undefined {
    return this.sense(at, "mark")?.mark;
  }

  ends(at: number, ending: Ending): boolean {
    return this.items[at]?.endings.includes(ending) ?? false;
  }

  isTaken(at: number): boolean {
    return this.#taken.has(at);
  }

  take(indexes: Iterable<number>): void {
    for (const at of indexes) this.#taken.add(at);
  }

  /** The next item that says something. Stops at marks and at what is taken. */
  after(at: number): number {
    return this.#step(at, 1);
  }

  before(at: number): number {
    return this.#step(at, -1);
  }

  /** The "not" that speaks about these items: "not in March", ஆடி மாசம் வேண்டாம். */
  denial(used: readonly number[]): number | undefined {
    const next = this.after(Math.max(...used));
    if (this.sense(next, "not")?.side === "post") return next;
    const before = this.before(Math.min(...used));
    const lead = this.link(before, "in", "pre") ? this.before(before) : before;
    return this.sense(lead, "not")?.side === "pre" ? lead : undefined;
  }

  #step(from: number, by: 1 | -1): number {
    let at = from + by;
    for (let skipped = 0; skipped < MOST_SKIPPED && this.#isPlainFiller(at); skipped += 1) at += by;
    return at;
  }

  #isPlainFiller(at: number): boolean {
    const senses = this.items[at]?.senses ?? [];
    return senses.length > 0 && senses.every((sense) => sense.is === "filler");
  }
}
