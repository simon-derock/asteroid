"""SPEC.md section 7.1"""

import pytest

from reference.varga import (
    CHARTS,
    DHANUSU,
    KADAGAM,
    KANNI,
    KUMBAM,
    MAGARAM,
    MEENAM,
    MESHAM,
    MITHUNAM,
    RISHABAM,
    SIGN_MAS,
    SIMMAM,
    THULAM,
    VIRUCHIGAM,
    parts,
    varga_sign,
)

DEGREE = 3_600_000


def test_there_are_16_charts_and_their_parts_cover_the_circle() -> None:
    assert CHARTS == (1, 2, 3, 4, 7, 9, 10, 12, 16, 20, 24, 27, 30, 40, 45, 60)
    for chart in CHARTS:
        starts = [start for start, _ in parts(chart)]
        assert starts[0] == 0
        assert starts == sorted(set(starts))
        assert len(starts) == 12 * (5 if chart == 30 else chart)


@pytest.mark.parametrize("chart", CHARTS)
def test_a_border_belongs_to_the_part_it_starts(chart: int) -> None:
    all_parts = parts(chart)
    for i, (start, sign) in enumerate(all_parts):
        assert varga_sign(chart, start) == sign
        assert varga_sign(chart, start + 1) == sign
        assert varga_sign(chart, (start - 1) % (12 * SIGN_MAS)) == all_parts[i - 1][1]


@pytest.mark.parametrize("chart", [7, 9, 16, 20, 27])
def test_these_charts_run_through_the_signs_without_a_break(chart: int) -> None:
    # A property the table does not mention: their start signs join up from sign to sign.
    assert [sign for _, sign in parts(chart)] == [i % 12 + 1 for i in range(12 * chart)]


# Worked by hand from the table: a longitude as sign and degrees, and its sign in each chart.
@pytest.mark.parametrize(
    ("sign", "degrees", "expected"),
    [
        (MESHAM, 0, {2: SIMMAM, 3: MESHAM, 24: SIMMAM, 30: MESHAM, 40: MESHAM, 60: MESHAM}),
        (MESHAM, 29, {2: KADAGAM, 3: DHANUSU, 4: MAGARAM, 9: DHANUSU, 10: MAGARAM, 30: THULAM}),
        (RISHABAM, 0, {2: KADAGAM, 7: VIRUCHIGAM, 9: MAGARAM, 10: MAGARAM, 24: KADAGAM}),
        (RISHABAM, 16, {2: SIMMAM, 3: KANNI, 4: VIRUCHIGAM, 12: VIRUCHIGAM, 30: MEENAM}),
        (MITHUNAM, 10, {3: THULAM, 9: MAGARAM, 30: DHANUSU, 45: MEENAM}),
        (KADAGAM, 12, {27: VIRUCHIGAM, 30: MEENAM, 40: KUMBAM}),
    ],
)
def test_worked_examples(sign: int, degrees: int, expected: dict[int, int]) -> None:
    longitude = (sign - 1) * SIGN_MAS + degrees * DEGREE
    assert {chart: varga_sign(chart, longitude) for chart in expected} == expected


def test_the_unequal_parts_of_d30() -> None:
    odd = [varga_sign(30, degree * DEGREE) for degree in (0, 5, 10, 18, 25)]
    even = [varga_sign(30, SIGN_MAS + degree * DEGREE) for degree in (0, 5, 12, 20, 25)]
    assert odd == [MESHAM, KUMBAM, DHANUSU, MITHUNAM, THULAM]
    assert even == [RISHABAM, KANNI, MEENAM, MAGARAM, VIRUCHIGAM]
