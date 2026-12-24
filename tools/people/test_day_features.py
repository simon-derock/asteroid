import json
import random
from datetime import date
from pathlib import Path

import numpy as np
import pytest
from day_features import (
    BODIES,
    D9_PART,
    GUARD,
    NAKSHATRA,
    SIGN,
    Positions,
    Span,
    features,
    julian_day,
    steady_part,
)

GOLDEN = Path(__file__).parents[2] / "tests" / "golden" / "positions.json"
MAS_PER_DEGREE = 3_600_000
UNIX_EPOCH_JD = 2440587.5
DAY_MS = 86_400_000


def test_positions_agree_with_the_independent_reference(positions: Positions) -> None:
    golden = json.loads(GOLDEN.read_bytes())
    columns = np.array(golden["rows"], dtype=np.float64).T
    ut1 = columns[golden["columns"].index("at")] / DAY_MS + UNIX_EPOCH_JD
    for body in BODIES:
        expected = columns[golden["columns"].index(body)] / MAS_PER_DEGREE
        apart = np.abs((positions.sidereal(body, ut1) - expected + 180) % 360 - 180)
        assert apart.max() * MAS_PER_DEGREE <= golden["tolerance"][body], body


@pytest.mark.parametrize(
    ("samples", "expected"),
    [
        ([30 + GUARD * 1.01, 60 - GUARD * 1.01], 1),
        ([30 + GUARD * 0.99, 45.0], -1),
        ([45.0, 60 - GUARD * 0.99], -1),
        ([59.9, 60.1], -1),
        ([359.0, 1.0], -1),
        ([330 + GUARD * 1.01, 360 - GUARD * 1.01], 11),
        ([0.0, 15.0], -1),
        # Turning back across the border and returning between the first and the last sample.
        ([31.0, 29.9, 31.0], -1),
    ],
)
def test_fame_003_a_part_counts_only_with_room_at_both_borders(
    samples: list[float], expected: int
) -> None:
    """FAME-003"""
    assert steady_part(np.array([samples]), SIGN).tolist() == [expected]


def test_fame_003_every_reported_sign_holds_at_every_moment_of_the_day(
    positions: Positions,
) -> None:
    """FAME-003 compared with a slow check of the exact definitions every ten minutes."""
    pick = random.Random(20261224)
    first, last = date(1850, 1, 1).toordinal(), date(2008, 12, 31).toordinal()
    starts = [julian_day(date.fromordinal(pick.randint(first, last))) for _ in range(150)]
    spans = [
        Span(start - pick.uniform(0, 0.6), start + 1 + pick.uniform(0, 0.6)) for start in starts
    ]
    found = features(positions, spans)
    known = 0
    for row, span in enumerate(spans):
        moments = np.arange(span.start, span.end, 1 / 144)
        for column, body in enumerate(BODIES):
            longitude = positions.sidereal(body, moments)
            signs = set((longitude // SIGN + 1).astype(int))
            # SPEC.md section 7.1: movable signs start at themselves, fixed at the 9th, dual at the
            # 5th. This is written out here instead of the shortcut that the builder uses.
            sign, part = longitude // SIGN, longitude % SIGN // D9_PART
            begin = (sign + np.choose((sign % 3).astype(int), [0, 8, 4])) % 12
            d9_signs = set(((begin + part) % 12 + 1).astype(int))
            for value, truth in (
                (found.d1[row, column], signs),
                (found.d9[row, column], d9_signs),
            ):
                assert value == 0 or truth == {value}, (body, span)
                known += value > 0
    assert known > 1500  # Otherwise "unknown" everywhere would pass.


def test_fame_003_a_day_is_too_long_for_the_moons_pada_and_almost_always_for_its_nakshatra(
    positions: Positions,
) -> None:
    """FAME-003 the reason why the pack has no nakshatra, pada or D9 sign of the Moon."""
    starts = np.arange(julian_day(date(1900, 1, 1)), julian_day(date(2000, 1, 1)), 7.3)
    moon = positions.sidereal("moon", np.concatenate([starts, starts + 1])).reshape(2, -1)
    travelled = (moon[1] - moon[0]) % 360
    pada = 360 / 108
    assert travelled.min() > 3 * pada
    # The share of days that begin and end in one nakshatra, even with no margin at all.
    assert np.mean(moon[0] // NAKSHATRA == moon[1] // NAKSHATRA) < 0.05
