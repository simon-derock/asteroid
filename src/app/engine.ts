import type { Engine, Language } from "../present/contract.ts";
import type { Terms } from "../present/terms.ts";
import { termsIn } from "../present/terms.ts";
import { createFakeEngine } from "./fake/engine.ts";

/** What the interface runs on. */
export interface Source {
  readonly engine: Engine;
  terms(language: Language): Terms;
  /** True while the dates are invented, so the interface can say so. */
  readonly preview: boolean;
}

// The one line to change when the real engine is connected. No other file names the fake.
export const source: Source = { engine: createFakeEngine(), terms: termsIn, preview: true };
