"""From a date of birth to the earliest and latest moment it can mean (FAME-003).

Two things widen a day. The clock of the birthplace is known only roughly, and an old date may have
been written in the Julian calendar without saying so.
"""

from collections.abc import Collection
from dataclasses import dataclass
from datetime import date, timedelta

from day_features import Span, julian_day
from wikidata import items

# Hours by which a legal clock can differ from the Sun's mean time at the birthplace. Measured with
# the IANA time zones at every town of more than 5,000 people, 1880 to 2026: at most 1.2 in India,
# or 1.9 during the war time of 1941 to 1945, 3.94 in the west of China and 3.2 elsewhere, apart
# from places near the date line.
INDIA_HOURS = 1.25
INDIA_WAR_TIME_HOURS = 2.0
WAR_TIME = (date(1941, 9, 1), date(1945, 10, 31))
WORLD_HOURS = 3.25
CHINA_HOURS = 4.0
# Near the date line the date itself depends on the side a place chose. These chose the near side:
# New Zealand, Russia and the United States.
DATE_LINE_DEGREES = 155.0
SETTLED_AT_THE_DATE_LINE = items("Q664 Q159 Q30")
# Manila was a day behind until the end of 1844.
MANILA_CHANGED = date(1845, 1, 1)
# The day has started first at UTC+15:14, in Alaska, and last at UTC-15:56, in Manila.
ANYWHERE_HOURS = (-15.5, 16.0)

INDIA = "Q668"
CHINA = "Q148"
PHILIPPINES = "Q928"

# The Julian calendar was still in use in some countries up to these days, in Gregorian dates.
CATHOLIC_COUNTRIES_CHANGED = date(1587, 11, 1)
BRITAIN_CHANGED = date(1753, 3, 1)  # Sweden was a few months later than Britain.
GREECE_CHANGED = date(1923, 3, 1)
# Austria, Belgium, Czechia, France, Hungary, Italy, Luxembourg, Poland, Portugal, Spain
GREGORIAN_SINCE_FIRST_YEARS = items("Q40 Q31 Q213 Q142 Q28 Q38 Q32 Q36 Q45 Q29")
# Russia, Ukraine, Belarus, Moldova, Georgia, Armenia, Azerbaijan, Kazakhstan, Uzbekistan,
# Turkmenistan, Kyrgyzstan, Tajikistan, Estonia, Latvia, Lithuania; then Bulgaria, Romania, Serbia,
# Montenegro, North Macedonia, Bosnia, Kosovo, Greece, Cyprus, Turkey, Albania
JULIAN_UNTIL_LAST_CENTURY = items(
    "Q159 Q212 Q184 Q217 Q230 Q399 Q227 Q232 Q265 Q874 Q813 Q863 Q191 Q211 Q37 "
    "Q219 Q218 Q403 Q236 Q221 Q225 Q1246 Q41 Q229 Q43 Q222"
)


@dataclass(frozen=True)
class Birth:
    # In the Gregorian calendar, as Wikidata gives it.
    day: date
    # The calendars that editors named for this day.
    said_julian: bool
    said_gregorian: bool
    # Degrees east, or None when the birthplace is unknown or as large as a country.
    longitude: float | None
    # Countries of the birthplace or, without one, of citizenship.
    countries: frozenset[str]


def julian_lag(written: date) -> timedelta:
    """How many days later a date written in the Julian calendar is in the Gregorian calendar."""
    year = written.year - (written.month <= 2)  # The gap grows on 29 February.
    return timedelta(days=year // 100 - year // 400 - 2)


def written_in_julian(day: date) -> date:
    """The Julian date that names the same day as this Gregorian date."""
    for lag in map(timedelta, range(9, 14)):
        if julian_lag(day - lag) == lag:
            return day - lag
    return day - timedelta(14)  # 29 February 1700, 1800 or 1900, which Python cannot write.


def changed_calendar(countries: Collection[str]) -> date:
    """The day from which every one of the countries used the Gregorian calendar."""
    if any(country in JULIAN_UNTIL_LAST_CENTURY for country in countries):
        return GREECE_CHANGED
    if countries and all(country in GREGORIAN_SINCE_FIRST_YEARS for country in countries):
        return CATHOLIC_COUNTRIES_CHANGED
    return BRITAIN_CHANGED


def possible_days(birth: Birth) -> tuple[date, date]:
    """First and last Gregorian day that the written date can mean."""
    if birth.said_julian and birth.said_gregorian:
        return birth.day, birth.day  # Two editors converted the date and agree.
    if birth.day < changed_calendar(birth.countries):
        # Wikidata assumes Gregorian after 1583 when an editor says nothing, so that label is no
        # proof. A Julian label is a deliberate choice.
        return birth.day, birth.day if birth.said_julian else birth.day + julian_lag(birth.day)
    return written_in_julian(birth.day) if birth.said_julian else birth.day, birth.day


def birth_span(birth: Birth) -> Span:
    first, last = possible_days(birth)
    before, after = _clock_hours(birth)
    return Span(julian_day(first) + before / 24, julian_day(last) + 1 + after / 24)


def _clock_hours(birth: Birth) -> tuple[float, float]:
    """Hours from 00:00 UTC to the earliest and the latest start of that day at the birthplace."""
    if birth.longitude is None or _date_is_unsettled(birth, birth.longitude):
        return ANYWHERE_HOURS
    if birth.countries == {INDIA}:
        war = WAR_TIME[0] <= birth.day <= WAR_TIME[1]
        margin = INDIA_WAR_TIME_HOURS if war else INDIA_HOURS
    else:
        margin = CHINA_HOURS if CHINA in birth.countries else WORLD_HOURS
    midnight = -birth.longitude / 15
    return midnight - margin, midnight + margin


def _date_is_unsettled(birth: Birth, longitude: float) -> bool:
    if PHILIPPINES in birth.countries and birth.day < MANILA_CHANGED:
        return True
    return abs(longitude) > DATE_LINE_DEGREES and not birth.countries <= SETTLED_AT_THE_DATE_LINE
