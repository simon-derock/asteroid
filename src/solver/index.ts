// The public surface of the solver folder. Everything else in it is internal.
export { type Change, type NearMiss, nearMisses, nearMissesInSteps } from "./near-misses.ts";
export type { LimbStay, SearchSources } from "./readers.ts";
export {
  type Found,
  type Query,
  ranked,
  type SearchStep,
  search,
  searchInSteps,
  type Wishes,
} from "./search.ts";
export { type SkyFact, SkyIndex } from "./sky-index.ts";
export { windowsWhere } from "./solve.ts";
export { type Here, openIndex, type Sources, sourcesAt } from "./sources.ts";
export {
  type Blocked,
  linkedSigns,
  type Piece,
  type Square,
  type Squares,
  squaresFor,
  squaresInSteps,
  wishesOf,
} from "./squares.ts";
export {
  atLeast,
  complement,
  covers,
  intersection,
  union,
  type Windows,
  windowsOf,
} from "./windows.ts";
