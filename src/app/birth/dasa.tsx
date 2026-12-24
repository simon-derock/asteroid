import { useState } from "react";
import type { DasaView } from "../../present/contract.ts";
import { Panel } from "../parts/controls.tsx";
import { useUi } from "../ui.tsx";
import { Table } from "./sheet.tsx";

/**
 * One table for each level. The first shows the nine dasas, and each of the others the parts of
 * the period that is chosen in the table before it. At first these are the ones that run now.
 */
export function Dasa({ dasa }: { readonly dasa: readonly DasaView[] }) {
  const { words } = useUi();
  const [chosen, setChosen] = useState<readonly string[]>([]);
  const tables: { periods: readonly DasaView[]; open: DasaView | undefined; title: string }[] = [];
  let periods = dasa;
  let title = words.birth.dasa;
  while (periods.length > 0) {
    const wanted = chosen[tables.length];
    const open = periods.find((one) => (wanted ? keyOf(one) === wanted : one.current));
    tables.push({ periods, open, title });
    const [name = "", next = ""] = words.birth.dasaLevels.slice(tables.length - 1);
    title = open ? words.birth.partsOf(open.lord, name, next) : "";
    periods = open?.parts ?? [];
  }
  return tables.map(({ periods, open, title }, depth) => (
    <Panel key={words.birth.dasaLevels[depth]} title={title} className="is-dasa">
      <Table
        head={[words.birth.dasaLevels[depth] ?? "", words.birth.starts, words.birth.ends]}
        rows={periods.map((period) => ({
          id: keyOf(period),
          now: period.current,
          cells: [
            period.parts.length > 0 ? (
              <button
                key="lord"
                type="button"
                className="pick"
                aria-pressed={period === open}
                onClick={() => setChosen([...tables.slice(0, depth).map(openKey), keyOf(period)])}
              >
                {period.lord}
              </button>
            ) : (
              period.lord
            ),
            period.start,
            period.end,
          ],
        }))}
      />
    </Panel>
  ));
}

const keyOf = ({ lord, start }: DasaView): string => `${lord} ${start}`;
const openKey = ({ open }: { readonly open: DasaView | undefined }): string =>
  open ? keyOf(open) : "";
