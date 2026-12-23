"""dasaYear.v1"""

from fractions import Fraction
from itertools import pairwise

import pytest

from reference.dasa import LORDS, NAKSHATRA_MAS, YEAR_MS, Period, chain, cycle, first_ms

BIRTH = 1_000_000_000_000
BHARANI_MIDDLE = NAKSHATRA_MAS + NAKSHATRA_MAS // 2


def test_dasa_year_v1_makes_a_cycle_of_120_years_of_365_25_days() -> None:
    assert sum(years for _, years in LORDS) == 120
    whole = cycle(0, BIRTH)
    assert whole.start == BIRTH
    assert whole.length == 43_830 * 86_400_000


def test_the_first_dasa_has_run_as_far_as_the_moon_has_crossed_its_nakshatra() -> None:
    first, second, *_ = cycle(BHARANI_MIDDLE, BIRTH).parts()
    assert (first.name, second.name) == ("venus", "sun")
    assert BIRTH - first.start == first.end - BIRTH == 10 * YEAR_MS


@pytest.mark.parametrize(("moon", "lord"), [(0, "ketu"), (NAKSHATRA_MAS - 1, "ketu")])
def test_a_nakshatra_border_belongs_to_the_nakshatra_it_starts(moon: int, lord: str) -> None:
    assert chain(moon, BIRTH, BIRTH)[0].name == lord
    assert chain(moon + NAKSHATRA_MAS, BIRTH, BIRTH)[0].name == "venus"


def test_smaller_periods_fill_the_larger_one_and_start_with_its_lord() -> None:
    def check(period: Period, depth: int) -> None:
        parts = list(period.parts())
        assert parts[0].lord == period.lord
        assert parts[0].start == period.start
        assert parts[-1].end == period.end
        assert all(a.end == b.start for a, b in pairwise(parts))
        if depth:
            check(parts[4], depth - 1)

    check(next(cycle(BHARANI_MIDDLE, BIRTH).parts()), 3)


def test_a_whole_millisecond_belongs_to_the_period_that_has_started() -> None:
    assert [first_ms(Fraction(n, 2)) for n in (2, 3, 4)] == [1, 2, 2]
    last = chain(BHARANI_MIDDLE, BIRTH, BIRTH + YEAR_MS)[3]
    assert chain(BHARANI_MIDDLE, BIRTH, first_ms(last.start))[3] == last
    assert chain(BHARANI_MIDDLE, BIRTH, first_ms(last.start) - 1)[3].end == last.start
