import { useState } from "react";
import type { Arrangement } from "../state/arrangement.ts";
import { toLink } from "../state/link.ts";
import { useUi } from "../ui.tsx";

/** Hands out a link that holds only where the planets are (BOARD-010). */
export function Share({ boards }: { readonly boards: readonly Arrangement[] }) {
  const { words } = useUi();
  const [state, setState] = useState<"idle" | "copied" | "manual">("idle");
  const address = `${location.origin}${location.pathname}#/board/${toLink(boards)}`;

  const share = async (): Promise<void> => {
    if (navigator.share && matchMedia("(pointer: coarse)").matches) {
      try {
        await navigator.share({ title: words.appName, url: address });
      } catch {
        // The user closed the share sheet.
      }
      return;
    }
    try {
      await navigator.clipboard.writeText(address);
      setState("copied");
    } catch {
      setState("manual");
    }
  };

  return (
    <div className="share">
      <button type="button" className="button is-plain" onClick={() => void share()}>
        {words.share.button}
      </button>
      <p className="hint">{words.share.hint}</p>
      <p role="status">{state === "copied" ? words.share.copied : ""}</p>
      {state === "manual" && (
        <label className="field">
          <span className="field-label">{words.share.copyThis}</span>
          <input type="text" readOnly value={address} onFocus={(e) => e.target.select()} />
        </label>
      )}
    </div>
  );
}
