import { findPlaces, type PlaceData } from "../places/index.ts";
import type { Language, PlaceChoice } from "../present/contract.ts";

/** A place that a word of the question may name. */
export interface PlaceMatch {
  readonly place: PlaceChoice;
  /** The name is recorded letter by letter as it was typed. Otherwise it only sounds alike. */
  readonly written: boolean;
  /** One more stands for ten times as many people, or for being close to home. */
  readonly worth: number;
}

/** Every place that goes by this whole name, the best known first. Empty when there is none. */
export type FindPlaces = (name: string) => readonly PlaceMatch[];

/** Looks names up in the places of the app and describes them in the language of the reader. */
export function placeFinder(data: PlaceData, language: Language): FindPlaces {
  return (name) => {
    // A name is compared in the script it was typed in, also when the app speaks the other one.
    const script = /\p{Script=Tamil}/u.test(name) ? "ta" : "en";
    const typed = findPlaces(data, name, script);
    const shown = script === language ? typed : findPlaces(data, name, language);
    return typed.flatMap(({ id, name: recorded, otherName, latitude, longitude }) => {
      const found = shown.find((one) => one.id === id);
      if (!found) return [];
      const { nameLanguage, otherName: _, ...rest } = found;
      const place = nameLanguage === language ? rest : { ...rest, nameLanguage };
      const written = [recorded, otherName ?? ""].some((one) => letters(one) === letters(name));
      return [{ place, written, worth: worthAt(data, latitude, longitude) }];
    });
  };
}

const letters = (name: string): string =>
  name
    .normalize("NFKD")
    .replace(/[\s'’.-]|\p{Script=Inherited}/gu, "")
    .toLowerCase();

function worthAt(data: PlaceData, latitude: number, longitude: number): number {
  let best = 0;
  for (
    let at = data.latitude.indexOf(latitude);
    at >= 0;
    at = data.latitude.indexOf(latitude, at + 1)
  ) {
    if (data.longitude[at] === longitude) best = Math.max(best, data.worth[at] ?? 0);
  }
  return best;
}
