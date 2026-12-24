from datetime import date

import pytest
from birth_span import Birth, birth_span, julian_lag, possible_days, written_in_julian
from day_features import Span, julian_day

INDIA, CHINA, BRITAIN, RUSSIA, ITALY, PHILIPPINES, SAMOA = (
    "Q668", "Q148", "Q145", "Q159", "Q38", "Q928", "Q683",
)  # fmt: skip


def birth(day: date, country: str = BRITAIN, longitude: float | None = 0.0, **said: bool) -> Birth:
    julian = said.get("julian", False)
    return Birth(day, julian, said.get("gregorian", not julian), longitude, frozenset({country}))


def hours(span: Span, day: date) -> tuple[float, float]:
    """Hours from 00:00 UTC on the day to both ends of the span."""
    midnight = julian_day(day)
    return round((span.start - midnight) * 24, 2), round((span.end - midnight) * 24, 2)


@pytest.mark.parametrize(
    ("written", "gregorian"),
    [
        # Both sides of each day on which the gap between the calendars grew.
        (date(1582, 10, 5), date(1582, 10, 15)),
        (date(1700, 2, 28), date(1700, 3, 10)),
        (date(1700, 3, 1), date(1700, 3, 12)),
        (date(1752, 9, 3), date(1752, 9, 14)),
        (date(1800, 2, 28), date(1800, 3, 11)),
        (date(1800, 3, 1), date(1800, 3, 13)),
        (date(1900, 2, 28), date(1900, 3, 12)),
        (date(1900, 3, 1), date(1900, 3, 14)),
        (date(1918, 2, 1), date(1918, 2, 14)),
    ],
)
def test_julian_dates_become_gregorian_and_back(written: date, gregorian: date) -> None:
    assert written + julian_lag(written) == gregorian
    assert written_in_julian(gregorian) == written


@pytest.mark.parametrize("country", [INDIA, BRITAIN, RUSSIA])
def test_fame_003_a_day_named_in_both_calendars_is_certain(country: str) -> None:
    """FAME-003"""
    day = date(1700, 1, 1)
    assert possible_days(birth(day, country, julian=True, gregorian=True)) == (day, day)


@pytest.mark.parametrize(
    ("country", "last_unsure"),
    [
        (ITALY, date(1587, 10, 31)),
        (BRITAIN, date(1753, 2, 28)),
        (INDIA, date(1753, 2, 28)),
        (RUSSIA, date(1923, 2, 28)),
    ],
)
def test_fame_003_an_old_date_may_be_julian_until_the_country_changed(
    country: str, last_unsure: date
) -> None:
    """FAME-003"""
    first_sure = date.fromordinal(last_unsure.toordinal() + 1)
    lag = julian_lag(last_unsure)
    assert possible_days(birth(last_unsure, country)) == (last_unsure, last_unsure + lag)
    assert possible_days(birth(first_sure, country)) == (first_sure, first_sure)
    # A Julian label is trusted while that calendar was in use, and doubted afterwards.
    assert possible_days(birth(last_unsure, country, julian=True)) == (last_unsure, last_unsure)
    assert possible_days(birth(first_sure, country, julian=True)) == (
        written_in_julian(first_sure),
        first_sure,
    )


def test_fame_003_a_place_in_several_countries_takes_the_latest_change() -> None:
    """FAME-003"""
    both = Birth(date(1900, 5, 1), False, True, 20.0, frozenset({ITALY, RUSSIA}))
    assert possible_days(both) == (date(1900, 5, 1), date(1900, 5, 14))


@pytest.mark.parametrize(
    ("day", "country", "longitude", "expected"),
    [
        # Local midnight at 75 degrees east is 5 hours before it is midnight in UTC.
        (date(1990, 5, 1), INDIA, 75.0, (-6.25, 20.25)),
        (date(1941, 8, 31), INDIA, 75.0, (-6.25, 20.25)),
        (date(1941, 9, 1), INDIA, 75.0, (-7.0, 21.0)),
        (date(1945, 10, 31), INDIA, 75.0, (-7.0, 21.0)),
        (date(1945, 11, 1), INDIA, 75.0, (-6.25, 20.25)),
        (date(1990, 5, 1), CHINA, 75.0, (-9.0, 23.0)),
        (date(1990, 5, 1), BRITAIN, -7.5, (-2.75, 27.75)),
        (date(1990, 5, 1), BRITAIN, None, (-15.5, 40.0)),
        (date(1844, 12, 31), PHILIPPINES, 120.0, (-15.5, 40.0)),
        (date(1845, 1, 1), PHILIPPINES, 120.0, (-11.25, 19.25)),
        (date(1990, 5, 1), SAMOA, -172.5, (-15.5, 40.0)),
        (date(1990, 5, 1), "Q664", 172.5, (-14.75, 15.75)),
    ],
)
def test_fame_003_the_day_is_the_one_on_a_clock_at_the_birthplace(
    day: date, country: str, longitude: float | None, expected: tuple[float, float]
) -> None:
    """FAME-003"""
    assert hours(birth_span(birth(day, country, longitude)), day) == expected


def test_fame_003_the_span_holds_the_whole_day_in_every_zone_of_the_country() -> None:
    """FAME-003 a legal clock is not the Sun's: the span covers the real day in known places."""
    from datetime import datetime, time
    from zoneinfo import ZoneInfo

    cases = [
        ("Asia/Kolkata", INDIA, 72.8),
        ("Asia/Kolkata", INDIA, 80.3),
        ("Asia/Kolkata", INDIA, 95.0),
        ("Asia/Shanghai", CHINA, 76.0),
        ("Europe/Madrid", "Q29", -8.7),
        ("Europe/London", BRITAIN, -5.7),
        ("America/New_York", "Q30", -84.4),
        ("America/Anchorage", "Q30", -161.8),
        ("Pacific/Honolulu", "Q30", -157.9),
        ("Pacific/Auckland", "Q664", 174.8),
        ("Europe/Moscow", RUSSIA, 37.6),
    ]
    for zone, country, longitude in cases:
        for year in range(1880, 2027):
            for month in (1, 4, 7, 10):
                day = date(year, month, 15)
                span = birth_span(birth(day, country, longitude))
                for ordinal, edge in ((day.toordinal(), 0), (day.toordinal() + 1, 1)):
                    local = datetime.combine(date.fromordinal(ordinal), time(), ZoneInfo(zone))
                    moment = local.timestamp() / 86_400 + 2_440_587.5
                    assert span.start <= moment if edge == 0 else moment <= span.end, (zone, day)
