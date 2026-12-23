"""Writes data/ephemeris/self-check.json: values computed by Skyfield without the data pack.

They show that the pack, the formulas in src/ephemeris and Skyfield agree. They come from the same
stream as the code, so they guard against regressions. The independent values are in tests/golden/.

Run from the repository root: python tools/ephemeris/build_self_check.py
"""

import json
from pathlib import Path

import numpy as np
from build_pack import DAYS, OUTPUT, SETTINGS, START_JD, UNIX_EPOCH_JD
from positions import (
    FULL_CIRCLE_MAS,
    MAS_PER_RADIAN,
    TARGETS,
    Array,
    kernel_from_command_line,
)
from series import Whole
from skyfield.api import load, load_file
from skyfield.framelib import ecliptic_frame
from skyfield.nutationlib import mean_obliquity
from skyfield.timelib import Time

DAY_MS = 86_400_000
# A planet closer to the Sun than this may be behind its disc, where the reference has no meaning.
CLEAR_OF_DISC = np.radians(0.28)
SPREAD = 60
NEAR_SUN = 12


def self_check(kernel_path: Path) -> dict[str, object]:
    kernel, times = load_file(str(kernel_path)), load.timescale(builtin=True)
    random = np.random.default_rng(20261224)
    first = round((START_JD + 2 - UNIX_EPOCH_JD) * DAY_MS)

    def at_times(milliseconds: Whole) -> Time:
        return times.ut1_jd(UNIX_EPOCH_JD + milliseconds / DAY_MS)

    def longitude(body: str, t: Time) -> Array:
        seen = kernel["earth"].at(t).observe(kernel[TARGETS[body]]).apparent()
        _, angle, _ = seen.frame_latlon(ecliptic_frame)
        return wrap((angle.radians - t._nutation_angles_radians[0]) * MAS_PER_RADIAN)

    def rows(body: str, milliseconds: Whole) -> list[list[float]]:
        found = longitude(body, at_times(milliseconds))
        return [[int(at), float(mas)] for at, mas in zip(milliseconds, found, strict=True)]

    def near_the_sun(body: str) -> Whole:
        candidates = first + random.integers(0, (DAYS - 4) * DAY_MS, 20_000)
        t = at_times(candidates)
        earth = kernel["earth"].at(t)
        apart = earth.observe(kernel[TARGETS[body]]).apparent(deflectors=())
        gap = apart.separation_from(earth.observe(kernel["sun"]).apparent(deflectors=())).radians
        order = np.argsort(np.where(gap > CLEAR_OF_DISC, gap, np.inf))
        return np.asarray(np.sort(candidates[order[:NEAR_SUN]]))

    spread = np.sort(first + random.integers(0, (DAYS - 4) * DAY_MS, SPREAD))
    longitudes = {
        body: rows(body, spread)
        + ([] if body in ("sun", "moon") else rows(body, near_the_sun(body)))
        for body in SETTINGS
    }
    t = at_times(spread)
    nutation = t._nutation_angles_radians
    orientation = {
        "nutationInLongitude": nutation[0] * MAS_PER_RADIAN,
        "trueObliquity": mean_obliquity(t.tdb) * 1000 + nutation[1] * MAS_PER_RADIAN,
        "greenwichSiderealTime": wrap(t.gast * FULL_CIRCLE_MAS / 24),
    }
    return {
        "about": "Skyfield with DE440s. Times are UT1 in milliseconds since 1970. Longitudes are "
        "apparent, from the mean equinox of date. Angles are in milliarcseconds.",
        "longitudes": longitudes,
        "orientation": {
            name: [
                [int(at), float(mas)] for at, mas in zip(spread, np.round(found, 2), strict=True)
            ]
            for name, found in orientation.items()
        },
    }


def wrap(mas: Array) -> Array:
    return np.asarray(np.round(mas % FULL_CIRCLE_MAS, 2))


def main() -> None:
    values = self_check(kernel_from_command_line(__doc__))
    text = json.dumps(values, separators=(",", ":")) + "\n"
    (OUTPUT / "self-check.json").write_text(text, encoding="utf-8")


if __name__ == "__main__":
    main()
