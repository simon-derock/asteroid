import { type ReactNode, useId, useState } from "react";
import type { ChartView, PieceView, ViewChart } from "../../present/contract.ts";
import { Ring } from "../board/ring.tsx";
import { Token } from "../board/token.tsx";
import { useUi } from "../ui.tsx";

/** The order of SPEC.md section 7.1. */
const CHARTS: readonly ViewChart[] = [
  "D1",
  "D2",
  "D3",
  "D4",
  "D7",
  "D9",
  "D10",
  "D12",
  "D16",
  "D20",
  "D24",
  "D27",
  "D30",
  "D40",
  "D45",
  "D60",
];

/** The South Indian chart with a choice of all 16 divisional charts, and the same as a list. */
export function ChartFigure({
  view,
  title,
  text,
}: {
  readonly view: ChartView;
  readonly title: string;
  readonly text: ReactNode;
}) {
  const { words, terms } = useUi();
  const id = useId();
  const [chart, setChart] = useState<ViewChart>("D1");
  const pieces = view.charts[chart];
  return (
    <>
      <div className="field chart-pick">
        <label className="field-label" htmlFor={id}>
          {words.birth.charts}
        </label>
        <select id={id} value={chart} onChange={(e) => setChart(e.target.value as ViewChart)}>
          {CHARTS.map((one) => (
            <option key={one} value={one}>
              {words.board.chartOption(terms.charts[one], one)}
            </option>
          ))}
        </select>
      </div>
      <Ring
        name={`birth-${chart}`}
        label={words.board.chart(terms.charts[chart])}
        face={(sign) => {
          const here = pieces.filter((piece) => piece.sign === sign);
          const name = terms.signs[sign - 1]?.name ?? "";
          return {
            label: here.length
              ? words.board.squareWith(name, here.map((piece) => piece.name).join(", "))
              : words.board.squareEmpty(name),
            tokens: here.map((piece) => <Token key={piece.body} body={piece.body} size="short" />),
          };
        }}
        courtyard={
          <div className="page sky-open">
            <span className="page-title">{title}</span>
            <span className="page-text">{text}</span>
          </div>
        }
      />
      <PieceList pieces={pieces} />
    </>
  );
}

/** Sign, degree and nakshatra of every piece (CHART-003). */
function PieceList({ pieces }: { readonly pieces: readonly PieceView[] }) {
  const { words, terms } = useUi();
  const degrees = pieces.some((piece) => piece.degree);
  const stars = pieces.some((piece) => piece.nakshatra);
  return (
    <details className="piece-list">
      <summary>{words.birth.pieces}</summary>
      <table>
        <thead>
          <tr>
            <th scope="col">{words.birth.piece}</th>
            <th scope="col">{words.birth.sign}</th>
            {degrees && <th scope="col">{words.birth.degree}</th>}
            {stars && <th scope="col">{words.birth.star}</th>}
          </tr>
        </thead>
        <tbody>
          {pieces.map((piece) => (
            <tr key={piece.body}>
              <th scope="row">{piece.name}</th>
              <td>{terms.signs[piece.sign - 1]?.name}</td>
              {degrees && <td className="number">{piece.degree}</td>}
              {stars && <td>{piece.nakshatra}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}
