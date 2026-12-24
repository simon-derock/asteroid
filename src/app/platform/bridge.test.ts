import { afterEach, describe, expect, it } from "vitest";
import type { Board, Engine, SearchEvent } from "../../present/contract.ts";
import { engineOver, type Port, serveEngine } from "./bridge.ts";

const BOARD: Board = {
  placements: [{ body: "mars", chart: "D1", sign: 5, wish: "must" }],
  from: "2026-01-01",
  to: "2026-12-31",
  place: {
    id: "chennai",
    name: "Chennai",
    detail: "Tamil Nadu, India",
    latitude: 13.0827,
    longitude: 80.2707,
    zone: "Asia/Kolkata",
  },
};
const progress = (done: number): SearchEvent => ({ kind: "progress", done });
const FINISHED: SearchEvent = { kind: "finished", total: 0, suggestions: [] };

const channels: MessageChannel[] = [];
afterEach(() => {
  for (const channel of channels.splice(0)) channel.port1.close();
});

/** An engine behind a real message channel, so everything really is copied and delayed. */
function behindPort(parts: Partial<Engine> | Promise<Partial<Engine>>): Engine {
  const channel = new MessageChannel();
  channels.push(channel);
  serveEngine(parts as Engine | Promise<Engine>, channel.port2);
  const engine = engineOver(channel.port1);
  channel.port1.start();
  channel.port2.start();
  return engine;
}

function gate(): { readonly opened: Promise<void>; open(): void } {
  let open = (): void => undefined;
  const opened = new Promise<void>((resolve) => {
    open = resolve;
  });
  return { opened, open };
}

async function collect(events: AsyncIterable<SearchEvent>): Promise<SearchEvent[]> {
  const all: SearchEvent[] = [];
  for await (const event of events) all.push(event);
  return all;
}

const never = (): AbortSignal => new AbortController().signal;

describe("a question", () => {
  it("SOLVE-009 is answered by the engine on the other side", async () => {
    const asked: string[] = [];
    const engine = behindPort({
      findPlaces: async (text) => {
        asked.push(text);
        return [BOARD.place];
      },
    });
    expect(await engine.findPlaces("chen")).toEqual([BOARD.place]);
    expect(asked).toEqual(["chen"]);
  });

  it("SOLVE-009 waits until the engine has loaded its data", async () => {
    const loaded = gate();
    const languages: string[] = [];
    const engine = behindPort(
      loaded.opened.then(() => ({
        setLanguage: async (language) => {
          languages.push(language);
        },
      })),
    );
    const answers = Promise.all([engine.setLanguage("ta"), engine.setLanguage("en")]);
    expect(languages).toEqual([]);
    loaded.open();
    await answers;
    expect(languages).toEqual(["ta", "en"]);
  });

  it("SOLVE-009 fails when the engine fails, and the next one still works", async () => {
    const engine = behindPort({
      findPlaces: async (text) => {
        if (text === "") throw new RangeError("nothing to look for");
        return [];
      },
    });
    await expect(engine.findPlaces("")).rejects.toThrow("nothing to look for");
    expect(await engine.findPlaces("x")).toEqual([]);
  });

  it("SOLVE-009 fails when the engine could not load", async () => {
    const engine = behindPort(Promise.reject(new Error("wrong hash")));
    await expect(engine.findPlaces("x")).rejects.toThrow("wrong hash");
  });
});

describe("a search", () => {
  it("SOLVE-009 shows each result as it is found", async () => {
    const more = gate();
    const engine = behindPort({
      async *search(boards) {
        yield progress(boards.length);
        await more.opened;
        yield FINISHED;
      },
    });
    const events = engine.search([BOARD], never())[Symbol.asyncIterator]();
    // The engine is still held back here, so this event cannot have waited for the end.
    expect((await events.next()).value).toEqual(progress(1));
    more.open();
    expect((await events.next()).value).toEqual(FINISHED);
    expect((await events.next()).done).toBe(true);
  });

  it("SOLVE-009 stops the engine when it is cancelled", async () => {
    const stopped = gate();
    const engine = behindPort({
      async *search(_boards, signal) {
        signal.addEventListener("abort", stopped.open);
        yield progress(0);
        await stopped.opened;
        yield FINISHED;
      },
    });
    const control = new AbortController();
    const seen: SearchEvent[] = [];
    for await (const event of engine.search([BOARD], control.signal)) {
      seen.push(event);
      control.abort();
    }
    await stopped.opened;
    expect(seen).toEqual([progress(0)]);
  });

  it("SOLVE-009 is cancelled at once, even while nobody is reading", async () => {
    const stopped = gate();
    const engine = behindPort({
      async *search(_boards, signal) {
        signal.addEventListener("abort", stopped.open);
        yield progress(0);
        await stopped.opened;
      },
    });
    const control = new AbortController();
    const events = engine.search([BOARD], control.signal)[Symbol.asyncIterator]();
    await events.next();
    control.abort();
    await stopped.opened;
    expect((await events.next()).done).toBe(true);
  });

  it("SOLVE-009 can be cancelled while the engine is calculating without a pause", async () => {
    let calculated = 0;
    const engine = behindPort({
      async *search() {
        for (;;) yield progress(calculated++);
      },
    });
    const control = new AbortController();
    for await (const _ of engine.search([BOARD], control.signal)) control.abort();
    // The endless search shares its thread with this answer, so it must have stopped or paused.
    await expect(engine.findPlaces("x")).rejects.toThrow();
    const reached = calculated;
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(calculated).toBe(reached);
  });

  it("SOLVE-009 stops the engine when the reader leaves early", async () => {
    const stopped = gate();
    const engine = behindPort({
      async *search(_boards, signal) {
        signal.addEventListener("abort", stopped.open);
        yield progress(0);
        await stopped.opened;
      },
    });
    for await (const _ of engine.search([BOARD], never())) break;
    await stopped.opened;
  });

  it("SOLVE-009 does not start when it is already cancelled", async () => {
    let started = false;
    const engine = behindPort({
      // biome-ignore lint/correctness/useYield: it must never get as far as an event.
      async *search() {
        started = true;
      },
    });
    expect(await collect(engine.search([BOARD], AbortSignal.abort()))).toEqual([]);
    await expect(engine.findPlaces("x")).rejects.toThrow();
    expect(started).toBe(false);
  });

  it("SOLVE-009 keeps two searches apart", async () => {
    const engine = behindPort({
      async *search(boards) {
        for (let done = 0; done < 3; done++) yield progress(boards.length * 10 + done);
      },
      async *openingTimes(_boards, owner) {
        for (let done = 0; done < 3; done++) yield progress(owner.nakshatra * 100 + done);
      },
    });
    const [board, opening] = await Promise.all([
      collect(engine.search([BOARD], never())),
      collect(engine.openingTimes([BOARD], { nakshatra: 4 }, never())),
    ]);
    expect(board).toEqual([10, 11, 12].map(progress));
    expect(opening).toEqual([400, 401, 402].map(progress));
  });

  it("SOLVE-009 fails when the engine fails, after the results found so far", async () => {
    const engine = behindPort({
      async *search() {
        yield progress(1);
        throw new Error("outside the sky");
      },
    });
    const events = engine.search([BOARD], never())[Symbol.asyncIterator]();
    expect((await events.next()).value).toEqual(progress(1));
    await expect(events.next()).rejects.toThrow("outside the sky");
  });
});

describe("a worker that cannot start", () => {
  it("SOLVE-009 fails every question instead of leaving it open", async () => {
    let breakDown = (_: Event): void => undefined;
    const dead: Port = {
      postMessage: () => undefined,
      addEventListener: (type, listener) => {
        if (type === "error") breakDown = listener;
      },
    };
    const engine = engineOver(dead);
    const waiting = engine.findPlaces("x");
    breakDown(new Event("error"));
    await expect(waiting).rejects.toThrow("The engine stopped");
    await expect(engine.findPlaces("y")).rejects.toThrow("The engine stopped");
    await expect(collect(engine.search([BOARD], never()))).rejects.toThrow("The engine stopped");
  });
});
