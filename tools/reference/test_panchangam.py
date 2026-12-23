"""tamilDay.v1, tamilMonth.v1 and the limbs"""

from datetime import date
from itertools import pairwise

import pytest

from reference.clock import MS_PER_DAY
from reference.panchangam import LIMBS, changes, india_midnight, part_at, tamil_calendar
from reference.sky import Sky

CHENNAI = (13.0827, 80.2707)
START = india_midnight(date(2026, 12, 20))


@pytest.mark.parametrize("name", ["tithi", "nakshatra", "yoga", "karana"])
def test_a_limb_changes_exactly_where_it_is_said_to(sky: Sky, name: str) -> None:
    count = LIMBS[name].count
    for at, part in changes(sky, name, START, START + 5 * MS_PER_DAY):
        assert part_at(sky, name, at - 5) == (part - 2) % count + 1
        assert part_at(sky, name, at + 5) == part


@pytest.mark.parametrize("name", ["tithi", "nakshatra", "yoga", "karana"])
def test_no_change_is_missed(sky: Sky, name: str) -> None:
    end = START + 40 * MS_PER_DAY
    parts = [part_at(sky, name, START), *(part for _, part in changes(sky, name, START, end))]
    following = [part % LIMBS[name].count + 1 for part in parts[:-1]]
    assert parts[1:] == following
    assert part_at(sky, name, end) == parts[-1]


@pytest.mark.parametrize(
    ("year", "first_of_thai", "enters_before_sunset"),
    [(2026, date(2026, 1, 14), True), (2027, date(2027, 1, 15), False)],
)
def test_tamil_month_v1_waits_for_a_sunset_with_the_sun_in_the_new_sign(
    sky: Sky, year: int, first_of_thai: date, enters_before_sunset: bool
) -> None:
    fourteenth, fifteenth = tamil_calendar(sky, *CHENNAI, date(year, 1, 14), date(year, 1, 15))
    ((entry, sign),) = changes(
        sky, "sunSign", india_midnight(date(year, 1, 10)), india_midnight(date(year, 1, 20))
    )
    assert sign == 10
    assert (entry < fourteenth.sunset) == enters_before_sunset
    first = fourteenth if enters_before_sunset else fifteenth
    assert (first.calendar, first.month, first.day) == (first_of_thai, 10, 1)


def test_tamil_day_v1_starts_at_sunrise_and_days_count_up(sky: Sky) -> None:
    days = tamil_calendar(sky, *CHENNAI, date(2026, 1, 1), date(2026, 12, 31))
    assert len(days) == 365
    for today, tomorrow in pairwise(days):
        assert today.sunrise < today.sunset < tomorrow.sunrise
        next_month = today.month % 12 + 1
        assert (tomorrow.month, tomorrow.day) in {(today.month, today.day + 1), (next_month, 1)}
