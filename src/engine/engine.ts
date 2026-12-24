import type { Engine, Language, SearchEvent } from "../present/contract.ts";
import { chartOf } from "./birth.ts";
import { type EngineData, type Loaded, load } from "./data.ts";
import { dayOn } from "./day.ts";
import { preparing } from "./prepare.ts";
import { searchBoards } from "./search.ts";
import { squaresOf } from "./squares.ts";

/**
 * Joins every part behind the contract. It returns at once: the first answer waits until the data
 * is ready. If the data cannot be used, every call says why.
 *
 * Each call answers in the language that was set when it was made.
 */
export function createEngine(data: EngineData): Engine {
  let language: Language = "ta";
  const loading = load(data);
  // Every call reports a failure, so it is not also an unhandled one.
  loading.catch(() => undefined);
  let searches = 0;
  if (data.rest) void prepare(data.rest).catch(() => undefined);

  /** Works ahead while nobody waits for an answer. */
  async function prepare(rest: () => Promise<void>): Promise<void> {
    const { index, now } = await loading;
    const steps = preparing(index, now());
    for (;;) {
      await rest();
      if (searches === 0 && steps.next().done) return;
    }
  }

  /** Hands on one event after the other and stops, without a last event, once it is cancelled. */
  async function* until(
    signal: AbortSignal,
    events: (loaded: Loaded) => Iterable<SearchEvent>,
  ): AsyncGenerator<SearchEvent, void> {
    const loaded = await loading;
    if (signal.aborted) return;
    searches += 1;
    try {
      for (const event of events(loaded)) {
        yield event;
        if (signal.aborted) return;
      }
    } finally {
      searches -= 1;
    }
  }

  return {
    async setLanguage(next) {
      language = next;
    },
    async day(place, date) {
      const spoken = language;
      return dayOn(await loading, place, date, spoken);
    },
    async chart(birth) {
      const spoken = language;
      return chartOf(await loading, birth, spoken);
    },
    async squares(board, body) {
      const spoken = language;
      return squaresOf(await loading, board, body, spoken);
    },
    search(boards, signal) {
      const spoken = language;
      return until(signal, (loaded) => searchBoards(loaded, boards, spoken));
    },
    findPlaces: () => notYet("the places"),
    sharedWith: () => notYet("the well-known people"),
    ask: () => notYet("the questions"),
    // biome-ignore lint/correctness/useYield: it stands here until the opening rules are connected.
    async *openingTimes() {
      await notYet("the opening rules");
    },
  };
}

/** A clear failure is better than an empty answer, which would look like a result. */
async function notYet(what: string): Promise<never> {
  throw new Error(`${what} are not connected yet`);
}
