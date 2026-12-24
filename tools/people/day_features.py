"""What is certain about a birth when only the day is known (FAME-003).

A sign is reported only if the planet stays in it from the earliest to the latest moment that the
day can mean, with room to spare. Everything else is 0, which means unknown.
"""

from dataclasses import dataclass
from datetime import date
from pathlib import Path
from typing import Any

import numpy as np
from delta_t import timescale
from numpy.typing import NDArray
from skyfield.api import load_file
from skyfield.framelib import ICRS_to_J2000
from skyfield.nutationlib import fundamental_arguments, mean_obliquity
from skyfield.precessionlib import compute_precession

Floats = NDArray[np.float64]
Ints = NDArray[np.int64]

BODIES = ("sun", "moon", "mars", "mercury", "jupiter", "venus", "saturn", "rahu")
# DE440 has the centre of mass of Mars, Jupiter and Saturn with their moons (SPEC.md, EPH-008).
TARGETS = {
    "sun": "sun",
    "moon": "moon",
    "mars": "mars barycenter",
    "mercury": "mercury",
    "jupiter": "jupiter barycenter",
    "venus": "venus",
    "saturn": "saturn barycenter",
}

FULL_CIRCLE = 360.0
SIGN = 30.0
D9_PART = 30.0 / 9
NAKSHATRA = 360.0 / 27

J2000 = 2451545.0
DAYS_PER_CENTURY = 36525.0
UNIX_EPOCH_JD = 2440587.5

# ayanamsa.lahiri.v1, SPEC.md section 2. The coefficients are the general precession in longitude
# of IAU 2006 (Capitaine, Wallace and Chapront 2003), in arcseconds per Julian century from J2000.
AYANAMSA_EPOCH = 2435553.5
AYANAMSA_AT_EPOCH = 23.245524743
PRECESSION = (5028.796195, 1.1054348, 0.00007964, -0.000023857, -0.0000000383)

# A position closer than this to a border counts as unsure. It is far more than the error of the
# positions, and more than a planet can move between two samples while it turns back.
GUARD = 1 / 60
SAMPLES = 5
BLOCK = 400
CHECK_BLOCK = 40


@dataclass(frozen=True)
class Span:
    """The earliest and latest moment of a birth, as Julian dates in UT1."""

    start: float
    end: float


@dataclass(frozen=True)
class Features:
    """Rows are people, columns are BODIES. Signs count from 1 for Mesham, and 0 is unknown."""

    d1: Ints
    d9: Ints
    nakshatra: Ints


def julian_day(day: date) -> float:
    """Start of a day in the Gregorian calendar."""
    return (day - date(1970, 1, 1)).days + UNIX_EPOCH_JD


def precession_since_j2000(tt: Floats | float) -> Any:
    t = (np.asarray(tt) - J2000) / DAYS_PER_CENTURY
    return sum(c * t ** (n + 1) for n, c in enumerate(PRECESSION)) / 3600


def ayanamsa(tt: Floats) -> Any:
    return AYANAMSA_AT_EPOCH + precession_since_j2000(tt) - precession_since_j2000(AYANAMSA_EPOCH)


class Positions:
    def __init__(self, kernel: Path) -> None:
        self._kernel = load_file(str(kernel))
        self._earth = self._kernel["earth"]
        self._times = timescale()

    def sidereal(self, body: str, ut1: Floats) -> Floats:
        """Degrees from 0 up to 360, by EPH-004: mean tropical longitude minus mean ayanamsa."""
        time = self._times.ut1_jd(ut1)
        tropical = self._node(time.tdb) if body == "rahu" else self._longitude(body, time)
        return np.asarray((tropical - ayanamsa(time.tt)) % FULL_CIRCLE)

    def _node(self, tdb: Floats) -> Floats:
        return np.asarray(np.degrees(fundamental_arguments((tdb - J2000) / DAYS_PER_CENTURY)[4]))

    def _longitude(self, body: str, time: Any) -> Floats:
        seen = self._earth.at(time).observe(self._kernel[TARGETS[body]]).apparent()
        x, y, z = np.einsum("ijn,jn->in", compute_precession(time.tdb), ICRS_to_J2000 @ seen.xyz.au)
        tilt = np.radians(mean_obliquity(time.tdb) / 3600)
        return np.asarray(np.degrees(np.arctan2(np.cos(tilt) * y + np.sin(tilt) * z, x)))


def steady_part(longitudes: Floats, size: float) -> Ints:
    """The part, from 0, that holds a whole row of samples with GUARD to spare, otherwise -1."""
    before = np.floor((longitudes - GUARD) / size)
    after = np.floor((longitudes + GUARD) / size)
    steady = (before == before[:, :1]).all(axis=1) & (after == before[:, :1]).all(axis=1)
    return np.where(steady, before[:, 0], -1).astype(np.int64)


def features(positions: Positions, spans: list[Span]) -> Features:
    parts = [_block(positions, spans[i : i + BLOCK]) for i in range(0, len(spans), BLOCK)]
    return Features(
        *(np.concatenate([getattr(p, f) for p in parts]) for f in ("d1", "d9", "nakshatra"))
    )


def check(positions: Positions, spans: list[Span], found: Features) -> int:
    """Recomputes every reported sign from samples at most half an hour apart, the slow way.

    Returns how many signs were checked, and raises when one of them does not hold.
    """
    checked = 0
    for first in range(0, len(spans), CHECK_BLOCK):
        some = spans[first : first + CHECK_BLOCK]
        count = int(np.ceil(max(span.end - span.start for span in some) * 48)) + 1
        moments = np.array([np.linspace(span.start, span.end, count) for span in some])
        for column, body in enumerate(BODIES):
            longitude = positions.sidereal(body, moments.ravel()).reshape(moments.shape)
            sign = longitude // SIGN
            # SPEC.md section 7.1: a movable sign starts at itself, a fixed one at the 9th from it
            # and a dual one at the 5th. The fast way above uses a shortcut instead.
            start = sign + np.choose((sign % 3).astype(np.int64), [0, 8, 4])
            d9 = (start + longitude % SIGN // D9_PART) % 12
            for reported, true in ((found.d1, sign), (found.d9, d9)):
                told = reported[first : first + CHECK_BLOCK, column]
                holds = (told == 0) | (true + 1 == told[:, None]).all(axis=1)
                if not holds.all():
                    raise ValueError(f"{body} changes sign during {some[int(np.argmin(holds))]}")
                checked += int((told > 0).sum())
    return checked


def _block(positions: Positions, spans: list[Span]) -> Features:
    start = np.array([span.start for span in spans])
    end = np.array([span.end for span in spans])
    steps = np.linspace(0, 1, SAMPLES)
    ut1 = (start[:, None] + (end - start)[:, None] * steps).ravel()
    d1 = np.zeros((len(spans), len(BODIES)), dtype=np.int64)
    d9 = np.zeros_like(d1)
    nakshatra = np.zeros(len(spans), dtype=np.int64)
    for column, body in enumerate(BODIES):
        longitudes = positions.sidereal(body, ut1).reshape(len(spans), SAMPLES)
        d1[:, column] = steady_part(longitudes, SIGN) + 1
        # The 108 parts of D9 run through the signs in order from Mesham.
        part = steady_part(longitudes, D9_PART)
        d9[:, column] = np.where(part < 0, 0, part % 12 + 1)
        if body == "moon":
            nakshatra = steady_part(longitudes, NAKSHATRA) + 1
    return Features(d1, d9, nakshatra)
