import { readPeople } from "../fame/index.ts";
import { readPlaceData } from "../places/index.ts";
import type { Engine, Language, SearchEvent } from "../present/contract.ts";
import { chartOf } from "./birth.ts";
import { compareSlots } from "./compare.ts";
import { type EngineData, type Loaded, load } from "./data.ts";
import { dayOn } from "./day.ts";
import { openingsOn } from "./openings.ts";
import { peopleLike } from "./people.ts";
import { placesFor } from "./places.ts";
import { preparing } from "./prepare.ts";
import { questionReader } from "./questions.ts";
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
  const places = once(async () => readPlaceData(await data.places()));
  const people = once(async () => readPeople(await data.people()));
  let questions: ReturnType<typeof questionReader> | undefined;
  /** Answers being worked on now. Preparing waits for them. */
  let busy = 0;
  let newestBoard = "";
  if (data.rest) void prepare(data.rest).catch(() => undefined);

  /** Works ahead while nobody waits for an answer. */
  async function prepare(rest: () => Promise<void>): Promise<void> {
    const { index, now } = await loading;
    const { near, far } = preparing(index, now());
    const work = async (steps: Iterator<void>): Promise<void> => {
      for (;;) {
        await rest();
        if (busy === 0 && steps.next().done) return;
      }
    };
    await work(near);
    // Reading them takes a moment, so it is done before anybody types the name of a town. If it
    // fails, the search for a town tries again and says why.
    await places().catch(() => undefined);
    await work(far);
  }

  /** Hands on one event after the other and stops, without a last event, once it is cancelled. */
  async function* until(
    signal: AbortSignal,
    events: (loaded: Loaded) => Iterable<SearchEvent>,
  ): AsyncGenerator<SearchEvent, void> {
    const loaded = await loading;
    if (signal.aborted) return;
    busy += 1;
    try {
      for (const event of events(loaded)) {
        yield event;
        if (signal.aborted) return;
      }
    } finally {
      busy -= 1;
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
      const asked = JSON.stringify(board);
      newestBoard = asked;
      const steps = squaresOf(await loading, board, body, spoken);
      busy += 1;
      try {
        for (;;) {
          const step = steps.next();
          if (step.done) return step.value;
          await data.rest?.();
          // The user has moved on, and the answer about the old board would be thrown away.
          if (newestBoard !== asked) throw new Error("a newer board was asked about");
        }
      } finally {
        busy -= 1;
      }
    },
    search(boards, signal) {
      const spoken = language;
      return until(signal, (loaded) => searchBoards(loaded, boards, spoken));
    },
    openingTimes(boards, owner, signal) {
      const spoken = language;
      return until(signal, (loaded) => openingsOn(loaded, boards, owner.nakshatra, spoken));
    },
    async compare(slots, board, owner) {
      const spoken = language;
      return compareSlots(await loading, slots, board, owner, spoken);
    },
    async findPlaces(text) {
      const spoken = language;
      return placesFor(await places(), text, spoken);
    },
    async sharedWith(subject) {
      const spoken = language;
      return peopleLike(await loading, await people(), subject, spoken);
    },
    async ask(text, current, answers = {}) {
      const spoken = language;
      const loaded = await loading;
      const towns = await places().catch(() => undefined);
      questions ??= questionReader();
      return questions(loaded, towns, text, current, answers, spoken);
    },
  };
}

/** Keeps what was made, but tries again after a failure, such as a lost connection. */
function once<T>(make: () => Promise<T>): () => Promise<T> {
  let made: Promise<T> | undefined;
  return () => {
    made ??= make().catch((error: unknown) => {
      made = undefined;
      throw error;
    });
    return made;
  };
}
