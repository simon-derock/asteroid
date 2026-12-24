import { termsIn } from "../../present/terms.ts";
import type { Source } from "../engine.ts";
import { createFakeEngine } from "./engine.ts";

/** Stands in for `source` of src/app/engine.ts in the build for the interface's browser tests. */
export const source: Source = { engine: createFakeEngine(), terms: termsIn, preview: true };
