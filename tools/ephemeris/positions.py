"""What the data pack stores: geocentric longitudes from JPL DE440, and Delta T.

Longitudes are apparent (light time and aberration) but without light deflection, and are
measured from the mean equinox of date, so nutation is not in them (SPEC.md, EPH-003 and EPH-004).
"""

import argparse
import hashlib
from pathlib import Path

import numpy as np
from delta_t import timescale
from numpy.typing import NDArray
from skyfield.api import load_file
from skyfield.framelib import ICRS_to_J2000
from skyfield.nutationlib import mean_obliquity
from skyfield.precessionlib import compute_precession

Array = NDArray[np.float64]

J2000 = 2451545.0
DAYS_PER_CENTURY = 36525.0
MAS_PER_RADIAN = 180 * 3_600_000 / np.pi
FULL_CIRCLE_MAS = 1_296_000_000

# Mars, Jupiter and Saturn are the centre of mass of the planet and its moons. DE440s has no other.
TARGETS = {
    "sun": "sun",
    "moon": "moon",
    "mercury": "mercury",
    "venus": "venus",
    "mars": "mars barycenter",
    "jupiter": "jupiter barycenter",
    "saturn": "saturn barycenter",
}

KERNEL_NAME = "de440s.bsp"
KERNEL_SHA256 = "c1c7feeab882263fc493a9d5a5b2ddd71b54826cdf65d8d17a76126b260a49f2"


def find_kernel() -> Path | None:
    """The kernel in the nearest `.cache` folder above this file, which a worktree shares."""
    candidates = (folder / ".cache" / KERNEL_NAME for folder in Path(__file__).resolve().parents)
    return next((path for path in candidates if path.exists()), None)


def kernel_from_command_line(description: str | None) -> Path:
    """The kernel named with --kernel or found in .cache, once its hash is confirmed."""
    parser = argparse.ArgumentParser(description=description)
    parser.add_argument("--kernel", type=Path, default=find_kernel())
    path: Path | None = parser.parse_args().kernel
    if path is None:
        parser.error(f"put {KERNEL_NAME} in .cache or name it with --kernel")
    found = hashlib.sha256(path.read_bytes()).hexdigest()
    if found != KERNEL_SHA256:
        parser.error(f"{path} is not the recorded {KERNEL_NAME}: SHA-256 {found}")
    return path


class Positions:
    """Reads one kernel. Every time is a Terrestrial Time Julian date unless its name says UT1."""

    def __init__(self, kernel: Path) -> None:
        self._kernel = load_file(str(kernel))
        self._earth = self._kernel["earth"]
        self._times = timescale()

    def longitude(self, body: str, tt: Array) -> Array:
        """Milliarcseconds, not wrapped into any particular turn."""
        target = self._kernel[TARGETS[body]]
        seen = self._earth.at(self._times.tt_jd(tt)).observe(target).apparent(deflectors=())
        x, y, _ = self._to_mean_ecliptic(seen.xyz.au, tt)
        return np.asarray(np.arctan2(y, x) * MAS_PER_RADIAN)

    def heliocentric(self, body: str, tt: Array) -> Array:
        """Position from the Sun's centre, in au, on the mean ecliptic and equinox of date."""
        target = self._kernel[TARGETS[body]] if body != "earth" else self._earth
        offset = (target - self._kernel["sun"]).at(self._times.tt_jd(tt)).xyz.au
        return self._to_mean_ecliptic(offset, tt)

    def delta_t(self, ut1: Array) -> Array:
        """TT minus UT1 in seconds: measured, then the curve described in the manifest."""
        return np.asarray(self._times.ut1_jd(ut1).delta_t, dtype=np.float64)

    def _to_mean_ecliptic(self, icrs: Array, tt: Array) -> Array:
        tdb = self._times.tt_jd(tt).tdb
        x, y, z = np.einsum("ijn,jn->in", compute_precession(tdb), ICRS_to_J2000 @ icrs)
        tilt = mean_obliquity(tdb) * 1000 / MAS_PER_RADIAN
        return np.array(
            [x, np.cos(tilt) * y + np.sin(tilt) * z, np.cos(tilt) * z - np.sin(tilt) * y]
        )
