"""Where things are: sidereal longitudes, and how the Earth is turned."""

from dataclasses import dataclass
from hashlib import sha256
from os import environ
from pathlib import Path
from typing import Any

import numpy as np
from skyfield.api import load_file
from skyfield.framelib import ICRS_to_J2000
from skyfield.functions import mxm, mxv, rot_x
from skyfield.nutationlib import fundamental_arguments, iau2000a_radians, mean_obliquity
from skyfield.precessionlib import compute_precession

from reference.clock import TIMESCALE, Floats, Time

KERNEL_NAME = "de440s.bsp"
MAS_PER_DEGREE = 3_600_000
FULL_CIRCLE_MAS = 360 * MAS_PER_DEGREE

# DE440s has planet centres only for Mercury and Venus. For the others it has the centre of mass
# of the planet with its moons, which is what this reference uses.
_TARGETS = {
    "sun": "sun",
    "moon": "moon",
    "mars": "mars barycenter",
    "mercury": "mercury",
    "jupiter": "jupiter barycenter",
    "venus": "venus",
    "saturn": "saturn barycenter",
}
BODIES = tuple(_TARGETS)
_SUN_JUPITER_SATURN = (10, 599, 699)

# ayanamsa.lahiri.v1, SPEC.md section 2.
_AYANAMSA_EPOCH_TT = 2_435_553.5
_AYANAMSA_AT_EPOCH_DEGREES = 23.245524743


def kernel_path() -> Path:
    """The ignored local copy, found from the main worktree or any worktree inside it."""
    if chosen := environ.get("ASTEROID_KERNEL"):
        return Path(chosen)
    for folder in Path(__file__).resolve().parents:
        if (path := folder / ".cache" / KERNEL_NAME).exists():
            return path
    raise FileNotFoundError(f"{KERNEL_NAME} is not in any .cache folder; set ASTEROID_KERNEL")


def kernel_sha256() -> str:
    return sha256(kernel_path().read_bytes()).hexdigest()


class Sky:
    def __init__(self) -> None:
        self.kernel: Any = load_file(str(kernel_path()))
        self.earth: Any = self.kernel["earth"]
        self.sun: Any = self.kernel["sun"]

    def apparent(self, body: str, time: Time, *, sun_bends_light: bool = True) -> Any:
        """Geocentric place with light time, aberration and, unless refused, light deflection."""
        deflectors = _SUN_JUPITER_SATURN if sun_bends_light else _SUN_JUPITER_SATURN[1:]
        target = self.kernel[_TARGETS[body]]
        return self.earth.at(time).observe(target).apparent(deflectors)

    def sidereal(self, body: str, time: Time, *, sun_bends_light: bool = True) -> Floats:
        """Degrees from 0 up to 360: the mean tropical longitude minus the mean ayanamsa."""
        place = self.apparent(body, time, sun_bends_light=sun_bends_light)
        _, longitude, _ = place.frame_latlon(MeanEcliptic)
        return np.asarray((longitude.degrees - ayanamsa(time)) % 360.0)


def mean_node(time: Time) -> Floats:
    """node.mean.v1: sidereal degrees of Rahu, from the IERS mean longitude of the lunar node."""
    centuries = np.atleast_1d((time.tdb - 2_451_545.0) / 36_525.0)
    node = np.degrees(fundamental_arguments(centuries)[4]).reshape(np.shape(time.tt))
    return np.asarray((node - ayanamsa(time)) % 360.0)


def ayanamsa(time: Time) -> Floats:
    """ayanamsa.lahiri.v1 in degrees, without nutation."""
    epoch = TIMESCALE.tt_jd(_AYANAMSA_EPOCH_TT)
    return _AYANAMSA_AT_EPOCH_DEGREES + general_precession(time) - general_precession(epoch)


def general_precession(time: Time) -> Floats:
    """General precession in longitude since J2000.0, in degrees.

    It is measured from Skyfield's IAU 2006 rotation matrices instead of the published polynomial:
    find where the ecliptic of date crosses the ecliptic of J2000.0, and see how much farther along
    the ecliptic that crossing is when counted from the equinox of date.
    """
    start = MeanEcliptic.rotation_at(TIMESCALE.J2000)
    turn = mxm(MeanEcliptic.rotation_at(time), _like(start.T, time))
    pole = turn[2]
    crossing = np.array([-pole[1], pole[0], np.zeros_like(pole[0])])
    seen_from_date = mxv(turn, crossing)
    before = np.arctan2(crossing[1], crossing[0])
    after = np.arctan2(seen_from_date[1], seen_from_date[0])
    return np.asarray((np.degrees(after - before) + 180.0) % 360.0 - 180.0)


class MeanEcliptic:
    """The mean ecliptic and equinox of date, as a Skyfield reference frame.

    Skyfield's own ecliptic frame includes nutation, which would have to be taken out again.
    """

    @staticmethod
    def rotation_at(time: Time) -> Floats:
        tilt = np.radians(mean_obliquity(time.tdb) / 3600.0)
        # Not `time.P`: reading that first makes Skyfield 1.55 fail when it needs `time.M` later.
        precession = compute_precession(time.tdb)
        return np.asarray(mxm(rot_x(-tilt), mxm(precession, _like(ICRS_to_J2000, time))))


def _like(matrix: Floats, time: Time) -> Floats:
    """The same matrix once for every instant in `time`."""
    if np.ndim(time.tt) == 0:
        return matrix
    return np.repeat(matrix[:, :, np.newaxis], len(time.tt), axis=2)


@dataclass(frozen=True)
class Orientation:
    """All in degrees."""

    ayanamsa: float
    true_obliquity: float
    nutation_in_longitude: float
    greenwich_sidereal_time: float


def orientation(time: Time) -> Orientation:
    in_longitude, in_obliquity = iau2000a_radians(time)
    return Orientation(
        ayanamsa=float(ayanamsa(time)),
        true_obliquity=float(mean_obliquity(time.tdb) / 3600.0 + np.degrees(in_obliquity)),
        nutation_in_longitude=float(np.degrees(in_longitude)),
        greenwich_sidereal_time=float(time.gast * 15.0),
    )


def mas(degrees: float | Floats) -> int:
    """The nearest whole milliarcsecond, from 0 up to a full circle."""
    return round(float(degrees) * MAS_PER_DEGREE) % FULL_CIRCLE_MAS
