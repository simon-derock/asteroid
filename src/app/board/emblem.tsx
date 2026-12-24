import type { ReactNode } from "react";
import type { BodyId } from "../../present/contract.ts";

/** Twelve rays around the Sun. */
const RAYS = Array.from({ length: 12 }, (_, at) => at * 30);

/**
 * One small woodcut for each piece, in the ink of the tile. `cut` takes ink away again. Rahu and
 * Ketu are the two nodes of the Moon and have no disc, so they carry the signs of the nodes.
 */
const DRAWINGS: Readonly<Record<BodyId | "lagnam", ReactNode>> = {
  sun: (
    <>
      <circle cx="24" cy="24" r="9.5" />
      {RAYS.map((turn) => (
        <path key={turn} d="M22.5 4h3v7.500h-3z" transform={`rotate(${turn} 24 24)`} />
      ))}
    </>
  ),
  moon: (
    <>
      <circle cx="23" cy="24" r="17" />
      <circle className="cut" cx="31" cy="19" r="14.5" />
    </>
  ),
  mars: (
    <>
      <circle cx="24" cy="24" r="14.5" />
      <ellipse className="cut" cx="24" cy="11.5" rx="5.5" ry="2" />
      <circle className="cut" cx="18" cy="24" r="3.2" />
      <circle className="cut" cx="29.5" cy="30" r="2.3" />
      <circle className="cut" cx="29" cy="20" r="1.5" />
    </>
  ),
  mercury: (
    <>
      <circle cx="29" cy="24" r="10.5" />
      <circle className="cut" cx="26" cy="21" r="2.3" />
      <circle className="cut" cx="32" cy="27.5" r="1.7" />
      <path d="M4 17.500h11v2.400H4zM8 22.800h7v2.400H8zM2 28.100h13v2.400H2z" />
    </>
  ),
  jupiter: (
    <>
      <circle cx="24" cy="24" r="18" />
      <path className="cut" d="M5 14.500h38v2H5zM5 20h38v3.500H5zM5 33h38v2H5z" />
      <ellipse className="cut" cx="30.5" cy="28.3" rx="4" ry="2.3" />
    </>
  ),
  venus: (
    <>
      <path d="M24 3c1.3 14 7 19.7 21 21-14 1.3-19.7 7-21 21-1.3-14-7-19.7-21-21 14-1.3 19.7-7 21-21z" />
      <circle cx="38.5" cy="9.5" r="2.2" />
      <circle cx="9.5" cy="38.5" r="1.5" />
    </>
  ),
  saturn: (
    <g transform="rotate(-20 24 24)">
      <path className="line" d="M3 24a21 6.5 0 0 1 42 0" />
      <circle className="edge" cx="24" cy="24" r="11.5" />
      <path className="edge line" d="M3 24a21 6.5 0 0 0 42 0" />
    </g>
  ),
  rahu: <NodeSign />,
  ketu: (
    <g transform="rotate(180 24 24)">
      <NodeSign />
    </g>
  ),
  lagnam: (
    <>
      <path d="M12 33a12 12 0 0 1 24 0zM3 35.500h42v3H3z" />
      <path className="line" d="M24 17V5M18.5 10.5 24 5l5.5 5.5" />
    </>
  ),
};

function NodeSign() {
  return (
    <>
      <path className="line" d="M17 32C8.5 22 12 8 24 8s15.5 14 7 24" />
      <circle className="line" cx="13.5" cy="35.5" r="4" />
      <circle className="line" cx="34.5" cy="35.5" r="4" />
    </>
  );
}

export function Emblem({ body }: { readonly body: BodyId | "lagnam" }) {
  return (
    <svg className="emblem" viewBox="0 0 48 48" aria-hidden="true">
      {DRAWINGS[body]}
    </svg>
  );
}
