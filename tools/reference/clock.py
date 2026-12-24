"""UTC milliseconds to and from Skyfield times.

SPEC.md TIME-004 uses UTC as UT1, and deltaT.v1 gives TT = UT1 + deltaT. Leap seconds are never
used. DeltaT is measured by the US Naval Observatory and the IERS, with their predictions, and then
follows Skyfield's curve to the long-term parabola of Stephenson, Morrison and Hohenkerk (2016).
"""

from datetime import UTC, datetime
from typing import Any

import numpy as np
from delta_t import timescale
from numpy.typing import ArrayLike, NDArray

type Floats = NDArray[np.float64]
# Skyfield has no type information, so its times are Any.
type Time = Any

MS_PER_DAY = 86_400_000
_UNIX_EPOCH_JD = 2_440_587.5
_SECONDS_PER_DAY = 86_400.0

TIMESCALE = timescale()


def time_at(utc_ms: ArrayLike) -> Time:
    """The Skyfield time whose UT1 is the given number of milliseconds since 1970."""
    days, rest = np.divmod(np.asarray(utc_ms, dtype=np.float64), MS_PER_DAY)
    whole = days + _UNIX_EPOCH_JD
    fraction = rest / MS_PER_DAY
    # DeltaT depends on TT. It changes by less than 0.01 s a day, so this settles at once.
    delta_t = 0.0
    for _ in range(3):
        delta_t = TIMESCALE.tt_jd(whole, fraction + delta_t / _SECONDS_PER_DAY).delta_t
    return TIMESCALE.tt_jd(whole, fraction + delta_t / _SECONDS_PER_DAY)


def utc_ms_of(time: Time) -> Floats:
    """Milliseconds since 1970 in UT1, before rounding."""
    return np.asarray(((time.whole - _UNIX_EPOCH_JD) + time.ut1_fraction) * MS_PER_DAY)


def delta_t_ms(time: Time) -> int:
    return round(float(time.delta_t) * 1000)


def epoch_ms(year: int, month: int = 1, day: int = 1, hour: int = 0, minute: int = 0) -> int:
    return round(datetime(year, month, day, hour, minute, tzinfo=UTC).timestamp() * 1000)
