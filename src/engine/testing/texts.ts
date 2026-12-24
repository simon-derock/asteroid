// Tests only. Finds every text for the reader in anything that a method of the engine returns.

/** Fields that name things for the program and are never shown. */
const NOT_SHOWN = new Set(["kind", "id", "body", "chart", "wish", "zone", "place", "from", "to"]);

export interface ShownText {
  /** Where it stands, such as `day.tithi.0.name`. */
  readonly path: string;
  readonly text: string;
}

export function textsIn(value: unknown, path = ""): readonly ShownText[] {
  if (typeof value === "string") return [{ path, text: value }];
  if (typeof value !== "object" || value === null) return [];
  return Object.entries(value).flatMap(([key, inner]) =>
    NOT_SHOWN.has(key) ? [] : textsIn(inner, path === "" ? key : `${path}.${key}`),
  );
}
