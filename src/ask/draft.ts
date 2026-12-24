import type { Item } from "./items.ts";
import type { Line } from "./line.ts";
import type { Meaning, NotUnderstood, Question, Unclear, Understood } from "./result.ts";
import type { Beyond, Sense } from "./sense.ts";
import type { Span } from "./text.ts";

export type Answers = Readonly<Record<string, number>>;

/** Collects what each part of the grammar found, and asks when there are two ways to read it. */
export class Draft {
  readonly understood: Understood[] = [];
  readonly #unclear: { at: number; entry: NotUnderstood }[] = [];
  readonly #questions: Question[] = [];
  readonly #passedOver: string[] = [];
  readonly #line: Line;
  readonly #answers: Answers;

  constructor(line: Line, answers: Answers) {
    this.#line = line;
    this.#answers = answers;
  }

  /** Takes the words and notes what they mean. */
  understand(used: readonly number[], meaning: Meaning): void {
    this.#line.take(used);
    this.understood.push({ text: this.#textOf(used), meaning });
  }

  /** Takes the words, but tells the user that they are not on the board. */
  leaveOut(used: readonly number[], why: NotUnderstood["why"], what?: Beyond): void {
    this.#line.take(used);
    for (const span of this.#runsOf(used)) {
      const at = span.start;
      this.#unclear.push({ at, entry: { ...span, why, ...(what ? { what } : {}) } });
    }
  }

  /**
   * The number of the option that holds: the only one, or the one the user chose. Undefined while
   * the user has not chosen. The words are taken in each case, because the question shows them.
   */
  choose(
    about: Question["about"],
    used: readonly number[],
    options: readonly Meaning[],
    /** False when even a single option is only a guess. */
    certain = true,
  ): number | undefined {
    if (options.length === 0) return undefined;
    if (options.length === 1 && certain) return 0;
    const start = Math.min(...used.map((at) => this.#line.items[at]?.start ?? 0));
    const id = `${about}@${start}`;
    const answer = this.#answers[id];
    if (answer !== undefined && options[answer] !== undefined) return answer;
    this.ask({ id, about, options, ...this.#wholeOf(used) });
    this.#line.take(used);
    return undefined;
  }

  /** Notes a word that changes nothing, so that every word is accounted for. */
  passOver({ text, word }: Item): void {
    if (word) this.#passedOver.push(text);
  }

  ask(question: Question): void {
    this.#questions.push(question);
  }

  unclear(): Unclear {
    const inOrder = [...this.#unclear].sort((a, b) => a.at - b.at).map(({ entry }) => entry);
    // A word that was typed without a gap is several items with one text.
    const seen = new Set<string>();
    const notUnderstood = inOrder.filter(({ start, end }) => {
      const key = `${start}-${end}`;
      return !seen.has(key) && seen.add(key);
    });
    const questions = [...this.#questions].sort((a, b) => a.start - b.start);
    return { notUnderstood, questions, passedOver: this.#passedOver };
  }

  #textOf(used: readonly number[]): string {
    return this.#runsOf(used)
      .map(({ text }) => text)
      .join(" … ");
  }

  #wholeOf(used: readonly number[]): Span {
    const runs = this.#runsOf(used);
    const start = runs[0]?.start ?? 0;
    return { text: this.#textOf(used), start, end: runs.at(-1)?.end ?? start };
  }

  /** The words as the user typed them. Small words between two used ones stay in the text. */
  #runsOf(used: readonly number[]): Span[] {
    const { items, text } = this.#line;
    const runs: { start: number; end: number; last: number }[] = [];
    for (const at of [...new Set(used)].sort((a, b) => a - b)) {
      const item = items[at];
      if (!item) continue;
      const run = runs.at(-1);
      const between = run ? items.slice(run.last + 1, at) : [];
      if (run && between.every(({ senses }) => senses.length > 0 && senses.every(isSmall))) {
        run.end = item.end;
        run.last = at;
      } else runs.push({ start: item.start, end: item.end, last: at });
    }
    return runs.map(({ start, end }) => ({ text: text.slice(start, end), start, end }));
  }
}

const isSmall = (sense: Sense): boolean =>
  sense.is === "filler" || (sense.is === "link" && sense.link === "in");
