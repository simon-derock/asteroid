"""deltaT.v1: how far the turning Earth is behind an even clock, TT minus UT1 (SPEC.md, section 2).

Both tables come from the US Naval Observatory and are inside Skyfield. The observatory marks its
Earth rotation data "Approved for public release: distribution unlimited". Skyfield's own choice
before 1973 is a table whose terms of reuse are not stated anywhere, so it is not used.
"""

from typing import Any

import numpy as np
from numpy.typing import NDArray
from skyfield.functions import load_bundled_npy
from skyfield.timelib import Timescale

type Floats = NDArray[np.float64]


def measured() -> tuple[Floats, Floats]:
    """Julian dates in TT with TT minus UT1 in seconds: twice a year, and daily from 1973."""
    old_tt, old_seconds = load_bundled_npy("historic_deltat.npy")
    recent = load_bundled_npy("iers.npz")
    tt = recent["tt_jd_minus_arange"] + np.arange(len(recent["tt_jd_minus_arange"]))
    before = old_tt < tt[0]
    return (
        np.concatenate([old_tt[before], tt]),
        np.concatenate([old_seconds[before], recent["delta_t_1e7"] / 1e7]),
    )


def timescale() -> Any:
    """Skyfield's time scale on these tables. After the last day it keeps Skyfield's own curve."""
    recent = load_bundled_npy("iers.npz")
    return Timescale(measured(), recent["leap_dates"], recent["leap_offsets"])
