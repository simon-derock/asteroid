import type { Language, PlaceChoice } from "../../present/contract.ts";
import type { ThemeChoice } from "../words/index.ts";
import type { Store } from "./storage.ts";

// The language, the theme and the last place of a search. A place of birth is never kept here.

const LANGUAGE = "asteroid.language.v1";
const THEME = "asteroid.theme.v1";
const PLACE = "asteroid.place.v1";

export function readLanguage(store: Store, device: readonly string[]): Language {
  const kept = read(store, LANGUAGE);
  if (kept === "ta" || kept === "en") return kept;
  return device.some((tag) => tag.toLowerCase().split("-")[0] === "ta") ? "ta" : "en";
}

export function keepLanguage(store: Store, language: Language): void {
  write(store, LANGUAGE, language);
}

export function readTheme(store: Store): ThemeChoice {
  const kept = read(store, THEME);
  return kept === "light" || kept === "dark" ? kept : "auto";
}

export function keepTheme(store: Store, theme: ThemeChoice): void {
  write(store, THEME, theme);
}

export function readPlace(store: Store): PlaceChoice | undefined {
  try {
    const place = JSON.parse(read(store, PLACE) ?? "null") as PlaceChoice | null;
    return typeof place?.id === "string" && typeof place.zone === "string" ? place : undefined;
  } catch {
    return undefined;
  }
}

export function keepPlace(store: Store, place: PlaceChoice): void {
  write(store, PLACE, JSON.stringify(place));
}

function read(store: Store, key: string): string | null {
  try {
    return store.getItem(key);
  } catch {
    return null;
  }
}

function write(store: Store, key: string, value: string): void {
  try {
    store.setItem(key, value);
  } catch {
    // Full or blocked: the choice holds until the page is closed.
  }
}
