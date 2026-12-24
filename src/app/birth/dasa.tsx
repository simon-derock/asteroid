import type { DasaView } from "../../present/contract.ts";
import { Panel } from "../parts/controls.tsx";
import { useUi } from "../ui.tsx";

/** The four periods that run now, from the longest to the shortest, and all of them on request. */
export function Dasa({ dasa }: { readonly dasa: readonly DasaView[] }) {
  const { words } = useUi();
  const running: DasaView[] = [];
  let level: readonly DasaView[] = dasa;
  for (;;) {
    const current = level.find((period) => period.current);
    if (!current) break;
    running.push(current);
    level = current.parts;
  }
  if (dasa.length === 0) return null;
  return (
    <Panel title={words.birth.dasa}>
      {running.length > 0 && (
        <>
          <h3>{words.birth.dasaNow}</h3>
          <ol className="dasa-now">
            {running.map((period) => (
              <li key={period.level}>
                <span className="hint">{words.birth.dasaLevels[period.level - 1]}</span>
                <strong>{period.lord}</strong>
                <span>{words.birth.until(period.end)}</span>
              </li>
            ))}
          </ol>
        </>
      )}
      <details>
        <summary>{words.birth.dasaAll}</summary>
        <Periods periods={dasa} />
      </details>
    </Panel>
  );
}

function Periods({ periods }: { readonly periods: readonly DasaView[] }) {
  const { words } = useUi();
  return (
    <ul className="periods">
      {periods.map((period) => {
        const line = (
          <>
            <strong>{period.lord}</strong> <span>{words.birth.span(period.start, period.end)}</span>
          </>
        );
        return (
          <li key={`${period.lord} ${period.start}`} className={period.current ? "is-running" : ""}>
            {period.parts.length > 0 ? (
              <details>
                <summary>{line}</summary>
                <Periods periods={period.parts} />
              </details>
            ) : (
              line
            )}
          </li>
        );
      })}
    </ul>
  );
}
