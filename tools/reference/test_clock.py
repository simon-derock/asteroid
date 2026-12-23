"""deltaT.v1"""

import numpy as np
import pytest

from reference.clock import epoch_ms, time_at, utc_ms_of


@pytest.mark.parametrize("year", [1900, 1956, 1972, 2026, 2099])
def test_delta_t_v1_uses_utc_as_ut1_without_leap_seconds(year: int) -> None:
    instants = np.array([epoch_ms(year) + offset for offset in (0, 1, 43_200_000, 86_399_999)])
    time = time_at(instants)
    assert np.allclose(utc_ms_of(time), instants, atol=0.01, rtol=0)
    assert np.allclose((time.tt - time.ut1) * 86_400, time.delta_t, atol=1e-4)


# Measured values published by the US Naval Observatory for the start of each year.
@pytest.mark.parametrize(("year", "seconds"), [(1980, 50.54), (2000, 63.83), (2010, 66.07)])
def test_delta_t_v1_matches_measured_years(year: int, seconds: float) -> None:
    assert float(time_at(epoch_ms(year)).delta_t) == pytest.approx(seconds, abs=0.02)
