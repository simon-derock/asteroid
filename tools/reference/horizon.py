"""What the horizon of a place cuts: sunrise, sunset and the Lagnam."""

from typing import Any

import numpy as np
from skyfield.almanac import find_risings, find_settings
from skyfield.api import wgs84
from skyfield.framelib import ecliptic_frame

from reference.clock import MS_PER_DAY, Floats, Time, time_at, utc_ms_of
from reference.sky import Sky, orientation

# sunrise.v1, SPEC.md section 2: 34' of refraction and 16' of solar radius.
SUNRISE_ALTITUDE_DEGREES = -50.0 / 60.0


def _crossings(
    sky: Sky, latitude: float, longitude: float, start: int, end: int, find: Any
) -> list[int]:
    observer = sky.earth + wgs84.latlon(latitude, longitude)
    times, crosses = find(
        observer, sky.sun, time_at(start), time_at(end), horizon_degrees=SUNRISE_ALTITUDE_DEGREES
    )
    # Skyfield also reports days on which the Sun only comes near the horizon.
    return [round(at) for at, real in zip(utc_ms_of(times), crosses, strict=True) if real]


def sunrises(sky: Sky, latitude: float, longitude: float, start: int, end: int) -> list[int]:
    """UTC milliseconds of every sunrise between two instants."""
    return _crossings(sky, latitude, longitude, start, end, find_risings)


def sunsets(sky: Sky, latitude: float, longitude: float, start: int, end: int) -> list[int]:
    return _crossings(sky, latitude, longitude, start, end, find_settings)


def solar_day(
    sky: Sky, latitude: float, longitude: float, midnight: int
) -> tuple[int | None, int | None]:
    """The first sunrise in the 24 hours after local mean midnight, and the sunset after it."""
    rises = sunrises(sky, latitude, longitude, midnight, midnight + MS_PER_DAY)
    if not rises:
        return None, None
    sets = sunsets(sky, latitude, longitude, rises[0], rises[0] + MS_PER_DAY)
    return rises[0], sets[0] if sets else None


def sun_altitude(sky: Sky, latitude: float, longitude: float, time: Time) -> Floats:
    """Degrees above the horizon seen from the place, without refraction."""
    observer = sky.earth + wgs84.latlon(latitude, longitude)
    altitude, _, _ = observer.at(time).observe(sky.sun).apparent().altaz()
    return np.asarray(altitude.degrees)


def lagnam(latitude: float, longitude: float, time: Time) -> float:
    """Sidereal degrees of the point of the ecliptic that is rising.

    No ascendant formula is used. The horizon and the ecliptic are planes, each given by its pole.
    They meet along a line, and the Lagnam is the end of that line in the east.
    """
    _, east, up = wgs84.latlon(latitude, longitude).rotation_at(time)
    ecliptic = ecliptic_frame.rotation_at(time)
    meeting = np.cross(up, ecliptic[2])
    if meeting @ east < 0:
        meeting = -meeting
    x, y, _ = ecliptic @ meeting
    turned = orientation(time)
    from_true_equinox = float(np.degrees(np.arctan2(y, x)))
    return (from_true_equinox - turned.nutation_in_longitude - turned.ayanamsa) % 360.0
