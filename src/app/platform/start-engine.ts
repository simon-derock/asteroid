import type { Engine } from "../../present/contract.ts";
import { engineOver } from "./bridge.ts";

/** Starts the engine in its own worker, so that the page never waits for a calculation. */
export function startEngine(): Engine {
  // Vite only builds a worker whose address is written inside `new Worker(...)`.
  return engineOver(new Worker(new URL("./engine.worker.ts", import.meta.url), { type: "module" }));
}
