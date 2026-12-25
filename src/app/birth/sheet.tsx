import { type ReactNode, useId, useState } from "react";
import type { ChartView, PieceView, ViewChart } from "../../present/contract.ts";
import { type HouseRow, houseOf, housesOf, meetingsOf } from "../../present/houses.ts";
import { Ring } from "../board/ring.tsx";
import { Panel } from "../parts/controls.tsx";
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

/** Rasi, Navamsa and one more chart of the reader's choice, side by side as on a printed sheet. */
export function Charts({
  view,
  born,
}: {
  readonly view: ChartView;
  /** The day, the hour and the place, for the middle of the first chart. */
  readonly born: ReactNode;
}) {
  const { words, terms } = useUi();
  const id = useId();
  const [other, setOther] = useState<ViewChart>("D10");
  const title = (chart: ViewChart) => words.board.chartOption(terms.charts[chart], chart);
  return (
    <>
      <figure className="figure">
        <figcaption>{title("D1")}</figcaption>
        <Printed view={view} chart="D1" middle={born} />
      </figure>
      <figure className="figure">
        <figcaption>{title("D9")}</figcaption>
        <Printed view={view} chart="D9" />
      </figure>
      <figure className="figure">
        <figcaption>
          <label className="unseen" htmlFor={id}>
            {words.birth.charts}
          </label>
          <select id={id} value={other} onChange={(e) => setOther(e.target.value as ViewChart)}>
            {CHARTS.map((one) => (
              <option key={one} value={one}>
                {title(one)}
              </option>
            ))}
          </select>
        </figcaption>
        <Printed view={view} chart={other} />
      </figure>
    </>
  );
}

/** One chart with the names in it, and in the middle whose sky it is. */
function Printed({
  view,
  chart,
  middle,
}: {
  readonly view: ChartView;
  readonly chart: ViewChart;
  readonly middle?: ReactNode;
}) {
  const { words, terms } = useUi();
  const pieces = view.charts[chart];
  const lagnam = pieces.find(({ body }) => body === "lagnam");
  return (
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
          tokens: here.map((piece) => <Entry key={piece.body} piece={piece} />),
        };
      }}
      courtyard={
        <div className="page">
          {middle ?? <span className="page-title">{terms.charts[chart]}</span>}
          {lagnam && (
            <span className="page-key">
              {`${lagnam.name}: ${terms.signs[lagnam.sign - 1]?.name}`}
            </span>
          )}
        </div>
      }
    />
  );
}

/** A name, and under it the degree where the square has room. */
function Entry({ piece }: { readonly piece: PieceView }) {
  return (
    <span className={`entry of-${piece.body}`} data-token={piece.body}>
      <span className="long">{piece.name}</span>
      <span className="brief">{piece.shortName}</span>
      {piece.degree && <span className="entry-degree">{piece.degree}</span>}
    </span>
  );
}

/** Sign, degree and nakshatra of every piece (CHART-003), its house, and its sign in D9 and D10. */
export function PieceTable({ view }: { readonly view: ChartView }) {
  const { words, terms } = useUi();
  const { D1, D9, D10 } = view.charts;
  const signIn = (chart: readonly PieceView[], { body }: PieceView): string => {
    const sign = chart.find((piece) => piece.body === body)?.sign;
    return (sign && terms.signs[sign - 1]?.name) ?? "";
  };
  return (
    <Panel title={words.birth.pieces} className="is-wide">
      <Table
        head={[
          words.birth.piece,
          words.birth.sign,
          words.birth.degree,
          words.birth.star,
          words.birth.starLord,
          words.birth.house,
          terms.charts.D9,
          terms.charts.D10,
        ]}
        rows={D1.map((piece) => ({
          id: piece.body,
          cells: [
            piece.name,
            signIn(D1, piece),
            piece.degree,
            piece.nakshatra,
            piece.starLord,
            houseOf(piece.sign, D1) ?? "",
            signIn(D9, piece),
            signIn(D10, piece),
          ],
        }))}
      />
    </Panel>
  );
}

/** Every house with its lord, where that lord stands, and who is in it. */
export function HouseTable({ view }: { readonly view: ChartView }) {
  const { words, language } = useUi();
  const houses = housesOf(view.charts.D1, language);
  if (houses.length === 0) return null;
  return (
    <Panel title={words.birth.houses} className="is-narrow">
      <Table
        head={[
          words.birth.house,
          words.birth.sign,
          words.birth.lord,
          words.birth.standing,
          words.birth.seenBy,
          words.birth.points,
        ]}
        rows={houses.map((row: HouseRow) => ({
          id: String(row.house),
          cells: [
            row.house,
            row.sign,
            `${row.lord} (${row.lordIn})`,
            row.standing.join(", "),
            row.seenBy.join(", "),
            row.points,
          ],
        }))}
      />
    </Panel>
  );
}

export function MeetingTable({ view }: { readonly view: ChartView }) {
  const { words, language } = useUi();
  const meetings = meetingsOf(view.charts.D1, language);
  if (meetings.length === 0) return null;
  return (
    <Panel title={words.birth.meetings} className="is-wide">
      <Table
        head={[words.birth.sign, words.birth.house, words.board.tray]}
        rows={meetings.map(({ sign, house, names }) => ({
          id: sign,
          cells: [sign, house ?? "", names.join(", ")],
        }))}
      />
    </Panel>
  );
}

export function Table({
  head,
  rows,
}: {
  readonly head: readonly string[];
  readonly rows: readonly {
    readonly id: string;
    readonly now?: boolean;
    readonly cells: readonly ReactNode[];
  }[];
}) {
  return (
    <table className={`table has-${head.length}`}>
      <thead>
        <tr>
          {head.map((name) => (
            <th key={name} scope="col">
              {name}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map(({ id, now, cells: [first, ...rest] }) => (
          <tr key={id} className={now ? "is-now" : ""}>
            <th scope="row">{first}</th>
            {rest.map((cell, at) => (
              <td key={head[at + 1]}>{cell}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
