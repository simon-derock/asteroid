import numpy as np
import pytest
from series import WIDEST_NARROW, Series, evaluate, fit, from_bytes, to_bytes

TURN = 1_296_000_000


def steady_wobble(day: np.ndarray) -> np.ndarray:
    """A made-up longitude: 13 degrees a day with a swing of 6 degrees, in milliarcseconds."""
    return np.asarray(3.6e6 * (100 + 13.0 * day + 6 * np.sin(day / 4.4)))


def wrapped_wobble(day: np.ndarray) -> np.ndarray:
    return np.asarray((steady_wobble(day) + TURN / 2) % TURN - TURN / 2)


@pytest.fixture(scope="module")
def series() -> Series:
    return fit(wrapped_wobble, start=0.0, days=800, piece_days=8, terms=13, turn=TURN)


def test_reports_the_largest_error_over_every_piece(series: Series) -> None:
    """BUD-001"""
    day = np.random.default_rng(1).uniform(0, 800, 20_000)
    gap = (evaluate(series, day) - steady_wobble(day) + TURN / 2) % TURN - TURN / 2
    assert np.abs(gap).max() <= series.max_error * 1.05
    assert series.max_error < 5


def test_pieces_meet_exactly_so_a_slow_planet_cannot_jump_back(series: Series) -> None:
    """EPH-002"""
    signs = np.where(np.arange(series.terms) % 2, -1, 1)
    ends = series.coefficients.sum(axis=1)[:-1]
    starts = (series.coefficients * signs).sum(axis=1)[1:]
    assert set((ends - starts) % TURN) == {0}


def test_bytes_hold_the_same_coefficients(series: Series) -> None:
    """EPH-006"""
    data = to_bytes(series)
    assert len(data) == len(series.coefficients) * (
        4 * series.wide + 2 * (series.terms - series.wide)
    )
    assert np.array_equal(from_bytes(data, series), series.coefficients)


def test_only_the_first_terms_need_32_bits(series: Series) -> None:
    """BUD-005"""
    assert np.abs(series.coefficients[:, series.wide :]).max() <= WIDEST_NARROW
    assert np.abs(series.coefficients[:, series.wide - 1]).max() > WIDEST_NARROW


def test_a_plain_value_is_not_wrapped() -> None:
    rising = fit(lambda day: 70_000 + 3 * day, start=0.0, days=64, piece_days=16, terms=4)
    assert evaluate(rising, np.array([0.0, 33.0, 64.0])) == pytest.approx([70_000, 70_099, 70_192])
