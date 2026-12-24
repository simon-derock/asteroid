// Carries the Engine interface between the page and a worker (SOLVE-009).
// The page calls engineOver(worker). The worker calls serveEngine(engine, self).

import type { Engine, SearchEvent } from "../../present/contract.ts";

/** What a Worker, a worker's own scope and a MessagePort have in common. */
export interface Port {
  postMessage(message: unknown): void;
  addEventListener(type: string, listener: (event: Event) => void): void;
}

type Args = readonly unknown[];
type Stream = {
  [Name in keyof Engine]: Engine[Name] extends (...args: never[]) => AsyncIterable<unknown>
    ? Name
    : never;
}[keyof Engine];
type Question = Exclude<keyof Engine, Stream>;
/** The arguments without the signal, which cannot be copied to another thread. */
type StreamArgs<Name extends Stream> =
  Parameters<Engine[Name]> extends [...infer Rest, AbortSignal] ? Rest : never;

type Request =
  | { readonly kind: "ask"; readonly id: number; readonly name: Question; readonly args: Args }
  | { readonly kind: "start"; readonly id: number; readonly name: Stream; readonly args: Args }
  | { readonly kind: "cancel"; readonly id: number };

type Reply =
  | { readonly kind: "answer"; readonly id: number; readonly value: unknown }
  | { readonly kind: "event"; readonly id: number; readonly event: SearchEvent }
  | { readonly kind: "end"; readonly id: number }
  | { readonly kind: "failed"; readonly id: number; readonly message: string };

/** How long a search may hold the worker before other messages get their turn. */
const TURN_MS = 8;

/**
 * The engine on the other side of `port`.
 * A cancelled search ends without a `finished` event and without an exception.
 */
export function engineOver(port: Port): Engine {
  const open = new Map<number, (reply: Reply) => void>();
  let lastId = 0;
  let stopped = "";

  const stop = (event: Event): void => {
    stopped = `The engine stopped: ${(event as ErrorEvent).message ?? event.type}`;
    for (const [id, hear] of [...open]) hear({ kind: "failed", id, message: stopped });
  };
  port.addEventListener("error", stop);
  port.addEventListener("messageerror", stop);
  port.addEventListener("message", (event) => {
    const reply = (event as MessageEvent<Reply>).data;
    open.get(reply.id)?.(reply);
  });

  function ask<Name extends Question>(name: Name, ...args: Parameters<Engine[Name]>) {
    return new Promise<unknown>((resolve, reject) => {
      if (stopped) throw new Error(stopped);
      const id = ++lastId;
      open.set(id, (reply) => {
        open.delete(id);
        if (reply.kind === "answer") resolve(reply.value);
        else if (reply.kind === "failed") reject(new Error(reply.message));
      });
      port.postMessage({ kind: "ask", id, name, args } satisfies Request);
    }) as ReturnType<Engine[Name]>;
  }

  async function* start<Name extends Stream>(
    name: Name,
    args: StreamArgs<Name>,
    signal: AbortSignal,
  ): AsyncGenerator<SearchEvent> {
    if (signal.aborted) return;
    if (stopped) throw new Error(stopped);
    const id = ++lastId;
    let arrived: Reply[] = [];
    let wake = (): void => undefined;
    let running = true;
    const cancel = (): void => {
      if (running) port.postMessage({ kind: "cancel", id } satisfies Request);
      running = false;
      wake();
    };
    open.set(id, (reply) => {
      if (reply.kind !== "event") running = false;
      arrived.push(reply);
      wake();
    });
    signal.addEventListener("abort", cancel);
    port.postMessage({ kind: "start", id, name, args } satisfies Request);
    try {
      for (;;) {
        const replies = arrived;
        arrived = [];
        for (const reply of replies) {
          if (signal.aborted || reply.kind === "end") return;
          if (reply.kind === "failed") throw new Error(reply.message);
          if (reply.kind === "event") yield reply.event;
        }
        if (signal.aborted) return;
        if (arrived.length === 0) {
          await new Promise<void>((resolve) => {
            wake = resolve;
          });
        }
      }
    } finally {
      signal.removeEventListener("abort", cancel);
      open.delete(id);
      cancel();
    }
  }

  return {
    setLanguage: (language) => ask("setLanguage", language),
    findPlaces: (text) => ask("findPlaces", text),
    day: (place, date) => ask("day", place, date),
    chart: (birth) => ask("chart", birth),
    squares: (board, body) => ask("squares", board, body),
    sharedWith: (subject) => ask("sharedWith", subject),
    ask: (text, current, answers) => ask("ask", text, current, answers),
    search: (boards, signal) => start("search", [boards], signal),
    compare: (slots, board, owner) => ask("compare", slots, board, owner),
    openingTimes: (boards, owner, signal) => start("openingTimes", [boards, owner], signal),
  };
}

/**
 * Answers every call that arrives at `port`. Calls wait until the engine has loaded.
 *
 * A search can only be cancelled between two of its events, so an engine should give at least
 * a `progress` event every few milliseconds.
 */
export function serveEngine(engine: Engine | Promise<Engine>, port: Port): void {
  const searches = new Map<number, AbortController>();
  const send = (reply: Reply): void => port.postMessage(reply);
  // A failed load is reported to every call below, so it is not also an unhandled error.
  Promise.resolve(engine).catch(() => undefined);

  port.addEventListener("message", (event) => {
    const request = (event as MessageEvent<Request>).data;
    switch (request.kind) {
      case "cancel":
        searches.get(request.id)?.abort();
        return;
      case "ask":
        void answer(request.id, request.name, request.args);
        return;
      case "start":
        void run(request.id, request.name, request.args);
        return;
    }
  });

  async function answer(id: number, name: Question, args: Args): Promise<void> {
    try {
      const ready = await engine;
      // engineOver has already checked that these arguments belong to this function.
      const call = ready[name].bind(ready) as (...args: Args) => Promise<unknown>;
      send({ kind: "answer", id, value: await call(...args) });
    } catch (error) {
      send({ kind: "failed", id, message: String(error) });
    }
  }

  async function run(id: number, name: Stream, args: Args): Promise<void> {
    const control = new AbortController();
    const { signal } = control;
    searches.set(id, control);
    try {
      const ready = await engine;
      if (signal.aborted) return;
      const call = ready[name].bind(ready) as (...args: Args) => AsyncIterable<SearchEvent>;
      let turnStarted = performance.now();
      for await (const event of call(...args, signal)) {
        if (signal.aborted) return;
        send({ kind: "event", id, event });
        if (performance.now() - turnStarted < TURN_MS) continue;
        await nextTurn();
        turnStarted = performance.now();
        if (signal.aborted) return;
      }
      send({ kind: "end", id });
    } catch (error) {
      if (!signal.aborted) send({ kind: "failed", id, message: String(error) });
    } finally {
      searches.delete(id);
    }
  }
}

/** Lets waiting messages in. A timer would do the same, but browsers slow repeated timers down. */
export function nextTurn(): Promise<void> {
  return new Promise((resolve) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => {
      port1.close();
      resolve();
    };
    port2.postMessage(0);
  });
}
