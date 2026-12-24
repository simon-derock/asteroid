import type { Engine, Language } from "../present/contract.ts";
import type { Terms } from "../present/terms.ts";
import { termsIn } from "../present/terms.ts";
import { startEngine } from "./platform/start-engine.ts";

/** What the interface runs on. */
export interface Source {
  readonly engine: Engine;
  terms(language: Language): Terms;
  /** True while the dates are invented, so the interface can say so. */
  readonly preview: boolean;
}

// `npm run build:fake` puts src/app/fake/source.ts here instead.
export const source: Source = { engine: startEngine(), terms: termsIn, preview: false };
