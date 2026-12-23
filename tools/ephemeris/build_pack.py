"""Builds data/ephemeris/planets.bin and its manifest from the JPL DE440s kernel.

Run from the repository root: python tools/ephemeris/build_pack.py
The same kernel and library versions always give the same bytes.
"""

import argparse
import hashlib
import json
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from importlib.metadata import version
from pathlib import Path

import numpy as np
from positions import (
    FULL_CIRCLE_MAS,
    KERNEL_NAME,
    KERNEL_SHA256,
    Positions,
    check_kernel,
    find_kernel,
)
from series import Series, fit, to_bytes

PACK_VERSION = "1.0.0"
OUTPUT = Path(__file__).resolve().parents[2] / "data" / "ephemeris"

# 52 days before 1900-01-01 and 51 after 2100-01-01, so that a Tamil month in progress at either
# end of the supported range can be traced back to its first day.
FIRST_DAY = datetime(1899, 11, 10, tzinfo=UTC)
DAYS = 73_152
UNIX_EPOCH_JD = 2440587.5
START_JD = UNIX_EPOCH_JD + (FIRST_DAY - datetime(1970, 1, 1, tzinfo=UTC)).days


@dataclass(frozen=True)
class Setting:
    piece_days: int
    terms: int


# The smallest setting tried for each body that keeps the error within 0.01 arcseconds.
SETTINGS = {
    "sun": Setting(32, 13),
    "moon": Setting(8, 12),
    "mercury": Setting(32, 21),
    "venus": Setting(32, 16),
    "mars": Setting(64, 26),
    "jupiter": Setting(64, 19),
    "saturn": Setting(64, 17),
}
DELTA_T = Setting(64, 9)


def build_one(positions: Positions, name: str) -> Series:
    """The longitudes take Terrestrial Time and Delta T takes UT1, both as Julian dates."""
    if name == "deltaT":
        source, turn = lambda ut1: positions.delta_t(ut1) * 1000, None
        setting = DELTA_T
    else:
        source, turn = lambda tt: positions.longitude(name, tt), FULL_CIRCLE_MAS
        setting = SETTINGS[name]
    return fit(
        source,
        start=START_JD,
        days=DAYS,
        piece_days=setting.piece_days,
        terms=setting.terms,
        turn=turn,
    )


def pack(fitted: dict[str, Series]) -> tuple[bytes, dict[str, object]]:
    data = b""
    layout = []
    for name, series in fitted.items():
        layout.append(
            {
                "name": name,
                "byteOffset": len(data),
                "pieces": len(series.coefficients),
                "pieceDays": series.piece_days,
                "terms": series.terms,
                "wideTerms": series.wide,
                "maxError": round(series.max_error, 2),
            }
        )
        data += to_bytes(series)
    # Delta T was -3 s in 1899 and stays below 100 s, so one day inside is always enough.
    first, last = FIRST_DAY + timedelta(days=1), FIRST_DAY + timedelta(days=DAYS - 1)
    manifest = {
        "id": "planets",
        "version": PACK_VERSION,
        "file": "planets.bin",
        "byteLength": len(data),
        "sha256": hashlib.sha256(data).hexdigest(),
        "range": {"start": iso(first), "end": iso(last)},
        "epoch": iso(FIRST_DAY),
        "series": layout,
        "notes": [
            "Longitudes are in milliarcseconds, for Terrestrial Time since epoch. They are "
            "geocentric, from the mean equinox of date, with light time and aberration but "
            "without light deflection.",
            "deltaT is TT minus UT1 in milliseconds, for UT1 since epoch (deltaT.v1).",
            "Mars, Jupiter and Saturn are the centre of mass of the planet and its moons.",
            "maxError is the largest fitting and rounding error found over every piece.",
        ],
        "sources": [
            {
                "name": f"NASA JPL DE440s ({KERNEL_NAME})",
                "origin": "https://naif.jpl.nasa.gov/pub/naif/generic_kernels/spk/planets/",
                "sha256": KERNEL_SHA256,
                "licence": "Free to use, no fee",
                "terms": "https://naif.jpl.nasa.gov/naif/rules.html",
            },
            {
                "name": f"Delta T from the tables inside Skyfield {version('skyfield')}",
                "origin": "IERS finals2000A.all from 1973-01-02 to 2027-01-22, the last "
                "year or so being IERS predictions; before that Table S15.2020 of Morrison, "
                "Stephenson, Hohenkerk and Zawilski (2021), doi:10.1098/rspa.2020.0776; after that "
                "Skyfield's curve joining the data to the long-term parabola of Stephenson, "
                "Morrison and Hohenkerk (2016), doi:10.1098/rspa.2016.0404",
                "licence": "Skyfield: MIT. Terms of the two underlying tables: unknown",
            },
        ],
        "builtWith": {name: version(name) for name in ("numpy", "skyfield")},
    }
    return data, manifest


def iso(moment: datetime) -> str:
    return moment.strftime("%Y-%m-%dT%H:%M:%SZ")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--kernel", type=Path, default=find_kernel())
    parser.add_argument("--output", type=Path, default=OUTPUT)
    options = parser.parse_args()
    if options.kernel is None:
        parser.error(f"put {KERNEL_NAME} in .cache or name it with --kernel")
    check_kernel(options.kernel)
    positions = Positions(options.kernel)
    data, manifest = pack({name: build_one(positions, name) for name in (*SETTINGS, "deltaT")})
    options.output.mkdir(parents=True, exist_ok=True)
    (options.output / "planets.bin").write_bytes(data)
    text = json.dumps(manifest, indent=2, ensure_ascii=False) + "\n"
    (options.output / "manifest.json").write_text(text, encoding="utf-8")
    print(f"{len(data) / 1024:.0f} KiB, SHA-256 {manifest['sha256']}")


if __name__ == "__main__":
    np.seterr(all="raise", under="ignore")
    main()
