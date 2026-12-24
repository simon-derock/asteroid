"""deltaT.v1, SPEC.md section 2."""

import numpy as np
import pytest
from delta_t import measured, timescale

DAILY_FROM = 2_441_684.5


# Copied from https://maia.usno.navy.mil/ser7/historic_deltat.data
@pytest.mark.parametrize(
    ("jd", "seconds"), [(2_441_317.5, 42.227), (2_441_500.5, 42.825), (2_445_700.5, 53.789)]
)
def test_the_curve_passes_through_the_published_values(jd: float, seconds: float) -> None:
    """DATA-001, TIME-004"""
    assert float(timescale().tt_jd(jd).delta_t) == pytest.approx(seconds, abs=0.002)


def test_only_the_two_tables_are_used_from_1899_to_their_end() -> None:
    """DATA-001: nothing of the table with unstated terms may be left in the curve."""
    tt, seconds = measured()
    asked = np.linspace(2_414_600, tt[-1], 100_001)
    assert np.allclose(timescale().tt_jd(asked).delta_t, np.interp(asked, tt, seconds), atol=1e-6)


def test_the_tables_meet_without_a_step() -> None:
    """TIME-004"""
    tt, seconds = measured()
    assert (np.diff(tt) > 0).all()
    join = int(np.searchsorted(tt, DAILY_FROM))
    assert abs(seconds[join] - seconds[join - 1]) < 0.005
