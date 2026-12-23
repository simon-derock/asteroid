"""When the limbs change, when the Sun changes sign, and the Tamil calendar that follows."""

from dataclasses import dataclass
from datetime import UTC, date, datetime, timedelta

import numpy as np
from numpy.typing import NDArray
from skyfield.searchlib import find_discrete

from reference.clock import MS_PER_DAY, Time, time_at, utc_ms_of
from reference.horizon import sunrises, sunsets
from reference.sky import Sky

INDIA_OFFSET_MS = 19_800_000  # UTC+05:30


@dataclass(frozen=True)
class Limb:
    """`count` equal parts of the circle made by adding multiples of the Moon and the Sun."""

    moon: int
    sun: int
    count: int
    # Shorter than the shortest part, so that no part falls between two samples.
    step_days: float


LIMBS = {
    "tithi": Limb(moon=1, sun=-1, count=30, step_days=0.3),
    "nakshatra": Limb(moon=1, sun=0, count=27, step_days=0.3),
    "yoga": Limb(moon=1, sun=1, count=27, step_days=0.3),
    "karana": Limb(moon=1, sun=-1, count=60, step_days=0.15),
    "sunSign": Limb(moon=0, sun=1, count=12, step_days=5.0),
}


class _PartNumber:
    """The number of the current part, in the form Skyfield's search asks for."""

    def __init__(self, sky: Sky, limb: Limb) -> None:
        self.sky = sky
        self.limb = limb
        self.step_days = limb.step_days

    def __call__(self, time: Time) -> NDArray[np.int64]:
        angle = np.zeros_like(time.tt)
        if self.limb.moon:
            angle = angle + self.limb.moon * self.sky.sidereal("moon", time)
        if self.limb.sun:
            angle = angle + self.limb.sun * self.sky.sidereal("sun", time)
        return np.asarray(np.floor((angle % 360.0) * self.limb.count / 360.0) + 1, dtype=np.int64)


def part_at(sky: Sky, name: str, utc_ms: int) -> int:
    return int(_PartNumber(sky, LIMBS[name])(time_at(utc_ms)))


def changes(sky: Sky, name: str, start: int, end: int) -> list[tuple[int, int]]:
    """Every change between two instants: when it happens and the part that then begins."""
    part_number = _PartNumber(sky, LIMBS[name])
    # Five samples in each round of narrowing need the fewest positions to reach 1 ms.
    times, parts = find_discrete(time_at(start), time_at(end), part_number, num=5)
    return [(round(at), int(part)) for at, part in zip(utc_ms_of(times), parts, strict=True)]


@dataclass(frozen=True)
class TamilDate:
    calendar: date
    # 1 is Chithirai and 12 is Panguni: the number of the Sun's sign.
    month: int
    day: int
    sunrise: int
    sunset: int


def india_date(utc_ms: int) -> date:
    return datetime.fromtimestamp((utc_ms + INDIA_OFFSET_MS) / 1000, tz=UTC).date()


def india_midnight(day: date) -> int:
    whole = datetime(day.year, day.month, day.day, tzinfo=UTC)
    return round(whole.timestamp() * 1000) - INDIA_OFFSET_MS


def tamil_calendar(
    sky: Sky, latitude: float, longitude: float, first: date, last: date
) -> list[TamilDate]:
    """tamilMonth.v1 for the Tamil days that begin on each calendar day at a place in India."""
    # A month has at most 32 days, so this lead-in always contains the start of the first month.
    begin = first - timedelta(days=40)
    start, end = india_midnight(begin), india_midnight(last) + MS_PER_DAY
    rises = sunrises(sky, latitude, longitude, start, end)
    sets = sunsets(sky, latitude, longitude, start, end)
    signs = _PartNumber(sky, LIMBS["sunSign"])(time_at(sets))

    found: list[TamilDate] = []
    day_number: int | None = None
    for i, (sunrise, sunset) in enumerate(zip(rises, sets, strict=True)):
        if i > 0 and signs[i] != signs[i - 1]:
            day_number = 1
        elif day_number is not None:
            day_number += 1
        calendar = india_date(sunrise)
        if calendar >= first:
            assert day_number is not None, "the lead-in contains no month start"
            found.append(TamilDate(calendar, int(signs[i]), day_number, sunrise, sunset))
    return found
