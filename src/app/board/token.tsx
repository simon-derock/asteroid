import type { BodyId, Wish } from "../../present/contract.ts";
import { useUi } from "../ui.tsx";

/** One planet as a round counter. A must is filled, and a prefer has a broken outline. */
export function Token({
  body,
  wish = "must",
  size,
}: {
  readonly body: BodyId | "lagnam";
  readonly wish?: Wish;
  readonly size: "full" | "short";
}) {
  const { terms } = useUi();
  const term = terms.bodies[body];
  return (
    <span className={`token token-${size} of-${body} is-${wish}`} data-token={body}>
      {size === "full" ? (
        term.name
      ) : (
        <>
          <span className="long">{term.name}</span>
          <span className="brief">{term.short}</span>
        </>
      )}
    </span>
  );
}
