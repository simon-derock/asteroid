"""Writes the constant tables that src/ephemeris needs beside the data pack.

Run from the repository root: PYTHONPATH=tools python tools/ephemeris/build_tables.py
"""

from pathlib import Path

import numpy as np
from build_pack import DAYS, START_JD
from positions import (
    DAYS_PER_CENTURY,
    J2000,
    Array,
    Positions,
    kernel_from_command_line,
)
from skyfield import nutationlib

OUTPUT = Path(__file__).resolve().parents[2] / "src" / "ephemeris"
PLANETS = ("mercury", "venus", "mars", "jupiter", "saturn")
# IAU 2000B is defined as the first 77 rows of IAU 2000A plus two constant offsets.
IAU_2000B_ROWS = 77


def nutation_table() -> str:
    rows = np.hstack(
        [
            nutationlib.nals_t[:IAU_2000B_ROWS],
            nutationlib.lunisolar_longitude_coefficients[:IAU_2000B_ROWS],
            nutationlib.lunisolar_obliquity_coefficients[:IAU_2000B_ROWS],
        ]
    )
    body = "\n".join(f"  [{', '.join(str(round(value)) for value in row)}]," for row in rows)
    return f"""// Written by tools/ephemeris/build_tables.py. Do not edit.

/**
 * The IAU 2000B nutation series: McCarthy and Luzum (2003), Celestial Mechanics and Dynamical
 * Astronomy 85, 37-49. Each row holds five multipliers, of the Moon's and the Sun's mean anomaly,
 * the Moon's argument of latitude, its elongation and its node. Then, in units of 0.0001
 * milliarcseconds, longitude: sine, sine per century, cosine; obliquity: cosine, cosine per
 * century, sine.
 */
export const NUTATION_TERMS: readonly (readonly number[])[] = [
{body}
];
"""


def orbit_table(positions: Positions) -> str:
    tt = START_JD + np.arange(0.0, DAYS, 2.0)
    inverse = {"sun": _inverse_distance(-positions.heliocentric("earth", tt))}
    slope = {}
    for planet in PLANETS:
        where = positions.heliocentric(planet, tt)
        inverse[planet] = _inverse_distance(where)
        slope[planet] = _latitude_slope(where, (tt - J2000) / DAYS_PER_CENTURY)
    return f"""// Written by tools/ephemeris/build_tables.py. Do not edit.

// Orbit shapes for the light deflection formula, fitted to JPL DE440s over the range of the pack.
// They are good to about 1% in distance and 8 arcseconds in latitude. Positions never use them.
// L is the longitude as seen from the Sun, from the mean equinox of date.

/**
 * 1 / distance from the Sun along the ecliptic, in au = a + b cos L + c sin L.
 * The row for the Sun gives its distance from the Earth, L being its longitude as we see it.
 */
export const INVERSE_DISTANCE = {{
{_rows(inverse)}
}} as const;

/** Height above the ecliptic / distance along it = (a + c T) cos L + (b + d T) sin L. */
export const LATITUDE_SLOPE = {{
{_rows(slope)}
}} as const;
"""


def _inverse_distance(where: Array) -> Array:
    """`where` is the planet from the Sun. For the Sun it is the Sun from the Earth."""
    longitude = np.arctan2(where[1], where[0])
    terms = [np.ones_like(longitude), np.cos(longitude), np.sin(longitude)]
    return _least_squares(terms, 1 / np.hypot(where[0], where[1]))


def _latitude_slope(where: Array, centuries: Array) -> Array:
    longitude = np.arctan2(where[1], where[0])
    cosine, sine = np.cos(longitude), np.sin(longitude)
    terms = [cosine, sine, centuries * cosine, centuries * sine]
    return _least_squares(terms, where[2] / np.hypot(where[0], where[1]))


def _least_squares(terms: list[Array], values: Array) -> Array:
    found, *_ = np.linalg.lstsq(np.stack(terms, axis=1), values, rcond=None)
    return np.asarray(found)


def _rows(table: dict[str, Array]) -> str:
    return "\n".join(
        f"  {name}: [{', '.join(np.format_float_positional(v, 7, trim='-') for v in values)}],"
        for name, values in table.items()
    )


def main() -> None:
    positions = Positions(kernel_from_command_line(__doc__))
    (OUTPUT / "nutation-terms.ts").write_text(nutation_table(), encoding="utf-8")
    (OUTPUT / "orbits.ts").write_text(orbit_table(positions), encoding="utf-8")


if __name__ == "__main__":
    main()
