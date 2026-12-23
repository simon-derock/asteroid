"""sunrise.v1 and the Lagnam"""

from math import atan2, cos, degrees, radians, sin, tan
from random import Random

import numpy as np
import pytest

from reference.clock import MS_PER_DAY, epoch_ms, time_at
from reference.horizon import lagnam, solar_day, sun_altitude
from reference.sky import Sky, orientation

PLACES = [(0.0, 0.0), (13.0827, 80.2707), (-33.9, 151.2), (51.5, -0.1), (60.0, 25.0)]


def turned_degrees(value: float) -> float:
    return (value + 180) % 360 - 180


@pytest.mark.parametrize(("latitude", "longitude"), PLACES)
def test_sunrise_v1_is_the_moment_the_centre_reaches_minus_50_minutes(
    sky: Sky, latitude: float, longitude: float
) -> None:
    for month in (3, 6, 12):
        midnight = epoch_ms(2026, month, 21) - round(longitude / 360 * MS_PER_DAY)
        sunrise, sunset = solar_day(sky, latitude, longitude, midnight)
        assert sunrise is not None and sunset is not None
        for crossing, direction in ((sunrise, 1), (sunset, -1)):
            before, after = sun_altitude(
                sky, latitude, longitude, time_at([crossing - 20, crossing + 20])
            )
            assert (before + 50 / 60) * direction < 0 < (after + 50 / 60) * direction


@pytest.mark.parametrize("month", [6, 12])
def test_sunrise_v1_finds_none_in_polar_day_and_night(sky: Sky, month: int) -> None:
    assert solar_day(sky, 78.2, 15.6, epoch_ms(2026, month, 21)) == (None, None)


def test_the_lagnam_agrees_with_the_textbook_formula() -> None:
    rng = Random(1)
    for _ in range(60):
        at = epoch_ms(1900) + int(rng.random() * 200 * 365.25 * MS_PER_DAY)
        latitude, longitude = rng.uniform(-60, 60), rng.uniform(-180, 180)
        time = time_at(at)
        turned = orientation(time)
        sidereal, tilt = (
            radians(turned.greenwich_sidereal_time + longitude),
            radians(turned.true_obliquity),
        )
        true = degrees(
            atan2(cos(sidereal), -(sin(sidereal) * cos(tilt) + tan(radians(latitude)) * sin(tilt)))
        )
        expected = true - turned.nutation_in_longitude - turned.ayanamsa
        apart = turned_degrees(lagnam(latitude, longitude, time) - expected)
        assert abs(apart) < 0.1 / 3_600_000


def test_the_lagnam_is_the_sun_when_its_centre_is_on_the_true_horizon(sky: Sky) -> None:
    # Sunrise without refraction or radius: the Sun itself is then the rising point.
    latitude, longitude = 13.0827, 80.2707
    midnight = epoch_ms(2026, 12, 23, 18, 30)
    instants = midnight + np.arange(6 * 60, 7 * 60) * 60_000
    altitude = sun_altitude(sky, latitude, longitude, time_at(instants))
    time = time_at(int(np.interp(0.0, altitude, instants)))
    apart = turned_degrees(lagnam(latitude, longitude, time) - float(sky.sidereal("sun", time)))
    # The Sun's parallax and latitude are below 10".
    assert abs(apart) < 20 / 3600
