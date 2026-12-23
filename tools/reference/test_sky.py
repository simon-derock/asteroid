"""ayanamsa.lahiri.v1, node.mean.v1 and the sidereal longitudes"""

import numpy as np
import pytest
from skyfield.framelib import ecliptic_frame

from reference.clock import TIMESCALE, Floats, Time, epoch_ms, time_at
from reference.sky import BODIES, Sky, ayanamsa, mean_node, orientation

YEARS = np.arange(1900, 2101, 10)
MAS = 1 / 3_600_000


def published_precession(time: Time) -> Floats:
    """IAU 2006 general precession in longitude, arcseconds. Capitaine et al. (2003), A&A 412."""
    terms = (0.0, 5028.796195, 1.1054348, 0.00007964, -0.000023857, -0.0000000383)
    return np.asarray(np.polynomial.Polynomial(terms)((time.tt - 2_451_545.0) / 36_525))


def test_ayanamsa_lahiri_v1_has_its_defined_value_at_its_epoch() -> None:
    assert float(ayanamsa(TIMESCALE.tt_jd(2_435_553.5))) == pytest.approx(23.245524743, abs=1e-12)


def test_ayanamsa_lahiri_v1_moves_by_the_published_precession() -> None:
    time = TIMESCALE.J(YEARS)
    epoch = TIMESCALE.tt_jd(2_435_553.5)
    expected = 23.245524743 + (published_precession(time) - published_precession(epoch)) / 3600
    # The published coefficients themselves are rounded; that alone is worth 0.001 mas by 2100.
    assert np.abs(ayanamsa(time) - expected).max() < 0.01 * MAS


def test_ayanamsa_lahiri_v1_with_nutation_is_the_official_true_value() -> None:
    # The Calendar Reform Committee fixed 23 deg 15' 00" for 1956-03-21, counted from the true
    # equinox. Source: Bhatnagar (1990), IAU Symposium 141, p. 186. Later work moved it 0.7".
    turned = orientation(TIMESCALE.tt_jd(2_435_553.5))
    assert turned.ayanamsa + turned.nutation_in_longitude == pytest.approx(23.25, abs=0.7 / 3600)


@pytest.mark.parametrize("body", BODIES)
def test_nutation_cancels_in_a_sidereal_longitude(sky: Sky, body: str) -> None:
    time = time_at(epoch_ms(1987, 4, 10))
    _, longitude, _ = sky.apparent(body, time).frame_latlon(ecliptic_frame)
    turned = orientation(time)
    expected = longitude.degrees - turned.nutation_in_longitude - turned.ayanamsa
    assert float(sky.sidereal(body, time)) == pytest.approx(expected % 360, abs=0.001 * MAS)


def test_node_mean_v1_agrees_with_another_published_formula() -> None:
    # Meeus, Astronomical Algorithms (1998), chapter 47.
    time = TIMESCALE.J(YEARS)
    t = (time.tt - 2_451_545.0) / 36_525
    other = 125.0445479 - 1934.1362891 * t + 0.0020754 * t**2 + t**3 / 467_441 - t**4 / 60_616_000
    apart = (mean_node(time) + ayanamsa(time) - other + 180) % 360 - 180
    assert np.abs(apart).max() < 0.2 / 3600


def test_the_earth_is_turned_as_in_a_published_example() -> None:
    # Meeus, Astronomical Algorithms (1998), examples 12.a and 22.a: 1987 April 10, 0h.
    turned = orientation(time_at(epoch_ms(1987, 4, 10)))
    assert turned.greenwich_sidereal_time / 15 * 3600 == pytest.approx(47_446.1351, abs=0.01)
    assert turned.nutation_in_longitude * 3600 == pytest.approx(-3.788, abs=0.1)
    assert turned.true_obliquity == pytest.approx(23 + 26 / 60 + 36.850 / 3600, abs=0.1 / 3600)


def test_the_sun_bends_light_most_at_the_edge_of_its_disc(sky: Sky) -> None:
    # Jupiter on 1907-07-15, just after it came out from behind the Sun. Starlight would shift
    # 1.75"; Jupiter is closer than the stars, so less.
    time = time_at(-1_971_175_887_751)
    shift = float(
        sky.sidereal("jupiter", time) - sky.sidereal("jupiter", time, sun_bends_light=False)
    )
    assert 0.5 < abs(shift) * 3600 < 1.75
