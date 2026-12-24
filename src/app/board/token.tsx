import type { BodyId, Wish } from "../../present/contract.ts";
import { useUi } from "../ui.tsx";
import { Emblem } from "./emblem.tsx";

/**
 * One planet as a small tile with the start of its name, so that a square with several of them
 * still shows its own name and number. In the tray there is room for its picture too. A must is
 * solid, and a prefer is only an outline.
 */
export function Token({
  body,
  wish = "must",
  picture = false,
}: {
  readonly body: BodyId | "lagnam";
  readonly wish?: Wish;
  readonly picture?: boolean;
}) {
  const { terms } = useUi();
  return (
    <span className={`token of-${body} is-${wish}`} data-token={body} aria-hidden="true">
      {picture && <Emblem body={body} />}
      <span className="token-name">{terms.bodies[body].short}</span>
    </span>
  );
}
