"""The 16 divisional charts, read directly from SPEC.md section 7.1. Whole numbers only."""

from collections.abc import Callable

SIGN_MAS = 108_000_000
_DEGREE_MAS = 3_600_000

(
    MESHAM, RISHABAM, MITHUNAM, KADAGAM, SIMMAM, KANNI,
    THULAM, VIRUCHIGAM, DHANUSU, MAGARAM, KUMBAM, MEENAM,
) = range(1, 13)  # fmt: skip


def _odd(sign: int) -> bool:
    return sign % 2 == 1


def _nth_from(sign: int, count: int) -> int:
    """Counting the sign itself as the first."""
    return (sign + count - 2) % 12 + 1


def _by_kind(sign: int, movable: int, fixed: int, dual: int) -> int:
    return (movable, fixed, dual)[(sign - 1) % 3]


def _by_element(sign: int, fire: int, earth: int, air: int, water: int) -> int:
    return (fire, earth, air, water)[(sign - 1) % 4]


def _forward(parts: int, start: Callable[[int], int]) -> tuple[int, Callable[[int, int], int]]:
    """Equal parts whose signs follow one another from a start sign."""
    return parts, lambda sign, k: _nth_from(start(sign), k + 1)


# For each chart of equal parts: how many, and the sign of part k (from 0) of a sign.
_EQUAL: dict[int, tuple[int, Callable[[int, int], int]]] = {
    1: _forward(1, lambda s: s),
    # The odd signs run backward here, from Simmam to Kadagam.
    2: (2, lambda s, k: (SIMMAM, KADAGAM)[k] if _odd(s) else (KADAGAM, SIMMAM)[k]),
    3: (3, lambda s, k: _nth_from(s, (1, 5, 9)[k])),
    4: (4, lambda s, k: _nth_from(s, (1, 4, 7, 10)[k])),
    7: _forward(7, lambda s: s if _odd(s) else _nth_from(s, 7)),
    9: _forward(9, lambda s: _by_kind(s, s, _nth_from(s, 9), _nth_from(s, 5))),
    10: _forward(10, lambda s: s if _odd(s) else _nth_from(s, 9)),
    12: _forward(12, lambda s: s),
    16: _forward(16, lambda s: _by_kind(s, MESHAM, SIMMAM, DHANUSU)),
    20: _forward(20, lambda s: _by_kind(s, MESHAM, DHANUSU, SIMMAM)),
    24: _forward(24, lambda s: SIMMAM if _odd(s) else KADAGAM),
    27: _forward(27, lambda s: _by_element(s, MESHAM, KADAGAM, THULAM, MAGARAM)),
    40: _forward(40, lambda s: MESHAM if _odd(s) else THULAM),
    45: _forward(45, lambda s: _by_kind(s, MESHAM, SIMMAM, DHANUSU)),
    60: _forward(60, lambda s: s),
}

# D30: the size of each part in degrees, and its sign.
_D30_ODD = ((5, MESHAM), (5, KUMBAM), (8, DHANUSU), (7, MITHUNAM), (5, THULAM))
_D30_EVEN = ((5, RISHABAM), (7, KANNI), (8, MEENAM), (5, MAGARAM), (5, VIRUCHIGAM))

CHARTS = tuple(sorted((*_EQUAL, 30)))


def parts_of_sign(chart: int, sign: int) -> list[tuple[int, int]]:
    """Each part of a sign: its first whole milliarcsecond within the sign, and its chart sign."""
    if chart == 30:
        found, start = [], 0
        for degrees, target in _D30_ODD if _odd(sign) else _D30_EVEN:
            found.append((start * _DEGREE_MAS, target))
            start += degrees
        return found
    count, target_of = _EQUAL[chart]
    # Rounded up: a seventh of a sign is not whole, and a border belongs to the part it starts.
    return [(-(-k * SIGN_MAS // count), target_of(sign, k)) for k in range(count)]


def parts(chart: int) -> list[tuple[int, int]]:
    """Every part of the whole circle, in order."""
    return [
        ((sign - 1) * SIGN_MAS + start, target)
        for sign in range(1, 13)
        for start, target in parts_of_sign(chart, sign)
    ]


def varga_sign(chart: int, longitude: int) -> int:
    """The slow way: the last part of the sign that has started."""
    sign, within = longitude // SIGN_MAS + 1, longitude % SIGN_MAS
    return [target for start, target in parts_of_sign(chart, sign) if start <= within][-1]
