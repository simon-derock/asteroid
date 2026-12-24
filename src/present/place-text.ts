import type { PlaceChoice } from "./contract.ts";

/**
 * What follows the name of a place. A town often has the name of its district, and Singapore that
 * of its country, so an area with the same name is not said a second time.
 */
export function areaOf({ name, detail }: Pick<PlaceChoice, "name" | "detail">): string {
  const [first, ...others] = detail.split(", ");
  return first === name ? others.join(", ") : detail;
}

export function placeText(place: Pick<PlaceChoice, "name" | "detail">): string {
  const area = areaOf(place);
  return area === "" ? place.name : `${place.name}, ${area}`;
}
