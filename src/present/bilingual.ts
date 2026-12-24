import type { Language } from "./contract.ts";

/** One meaning in both languages. Leaving one out does not compile (L10N-002). */
export type Bilingual = Readonly<Record<Language, string>>;

/** A list of exactly `N` entries, so a missing name does not compile either. */
export type Exactly<
  N extends number,
  T,
  Built extends readonly T[] = [],
> = Built["length"] extends N ? Built : Exactly<N, T, readonly [...Built, T]>;

/** Entry `number` of a list that counts from 1, as the engine does. */
export function nth<T>(list: readonly T[], number: number, what: string): T {
  const entry = Number.isInteger(number) ? list[number - 1] : undefined;
  if (entry === undefined) throw new RangeError(`not a ${what}: ${number}`);
  return entry;
}

/** The same keys with a new value for each. */
export function mapped<K extends string | number, From, To>(
  record: Readonly<Record<K, From>>,
  change: (value: From, key: K) => To,
): Readonly<Record<K, To>> {
  const entries = Object.entries(record).map(([key, value]) => [
    key,
    change(value as From, key as unknown as K),
  ]);
  return Object.fromEntries(entries) as Readonly<Record<K, To>>;
}
