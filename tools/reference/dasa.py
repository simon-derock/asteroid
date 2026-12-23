"""Vimshottari periods in exact fractions of a millisecond."""

from collections.abc import Iterator
from dataclasses import dataclass
from fractions import Fraction
from math import ceil

NAKSHATRA_MAS = 48_000_000
# dasaYear.v1, SPEC.md section 2: 365.25 days.
YEAR_MS = 31_557_600_000
CYCLE_YEARS = 120

# The order starts with the lord of Ashwini and repeats every nine nakshatras.
LORDS = (
    ("ketu", 7),
    ("venus", 20),
    ("sun", 6),
    ("moon", 10),
    ("mars", 7),
    ("rahu", 18),
    ("jupiter", 16),
    ("saturn", 19),
    ("mercury", 17),
)


@dataclass(frozen=True)
class Period:
    lord: int
    start: Fraction
    length: Fraction

    @property
    def end(self) -> Fraction:
        return self.start + self.length

    @property
    def name(self) -> str:
        return LORDS[self.lord][0]

    def parts(self) -> Iterator["Period"]:
        """Nine smaller periods in the same proportions, starting with this period's own lord."""
        start = self.start
        for step in range(9):
            lord = (self.lord + step) % 9
            length = self.length * LORDS[lord][1] / CYCLE_YEARS
            yield Period(lord, start, length)
            start += length


def cycle(moon: int, birth: int) -> Period:
    """The 120 years that began with the dasa running at birth, so usually before birth."""
    lord = moon // NAKSHATRA_MAS % 9
    elapsed = Fraction(moon % NAKSHATRA_MAS, NAKSHATRA_MAS) * LORDS[lord][1] * YEAR_MS
    return Period(lord, birth - elapsed, Fraction(CYCLE_YEARS * YEAR_MS))


def chain(moon: int, birth: int, at: int) -> list[Period]:
    """Dasa, bukthi, antharam and sookshmam at an instant."""
    found: list[Period] = []
    whole = cycle(moon, birth)
    for _ in range(4):
        whole = next(part for part in whole.parts() if part.start <= at < part.end)
        found.append(whole)
    return found


def first_ms(instant: Fraction) -> int:
    """The first whole millisecond at or after an exact instant."""
    return ceil(instant)
