"""Chebyshev pieces with whole-number coefficients: fitting, measuring and packing.

A series covers a span of days in pieces of equal length. In each piece the value is
`sum(coefficients[k] * T_k(x))`, with x running from -1 to 1. Angles are in milliarcseconds and
Delta T is in milliseconds, so whole coefficients are fine enough.
"""

from collections.abc import Callable
from dataclasses import dataclass

import numpy as np
from numpy.polynomial import chebyshev
from numpy.typing import NDArray

Array = NDArray[np.float64]
Whole = NDArray[np.int64]

WIDEST_NARROW = 32_767
# Well above the terms kept, so what is cut off is known rather than folded back.
FIT_POINTS = 40
# Pieces handled at once. It only limits memory.
BATCH = 1000


@dataclass(frozen=True)
class Series:
    start: float
    piece_days: int
    terms: int
    # Terms stored in 32 bits. The later, smaller ones fit in 16.
    wide: int
    coefficients: Whole
    # Largest distance from the source, at points spread over every piece.
    max_error: float


def fit(
    source: Callable[[Array], Array],
    *,
    start: float,
    days: int,
    piece_days: int,
    terms: int,
    turn: int | None = None,
) -> Series:
    """Fits `source`, a function of Julian date. `turn` is one full circle if it is an angle."""
    pieces = -(-days // piece_days)
    nodes = np.cos(np.pi * (np.arange(FIT_POINTS) + 0.5) / FIT_POINTS)[::-1]
    # Four points per term, both ends included, none of them a fitting point.
    checks = np.linspace(-1, 1, 4 * terms + 3)
    points = np.concatenate([nodes, checks])
    order = np.argsort(points)
    coefficients = np.empty((pieces, terms), dtype=np.int64)
    worst = 0.0
    for first in range(0, pieces, BATCH):
        index = np.arange(first, min(first + BATCH, pieces))
        when = start + piece_days * (index[:, None] + (points[order] + 1) / 2)
        sorted_values = source(when.ravel()).reshape(when.shape)
        if turn is not None:
            sorted_values = np.unwrap(sorted_values, axis=1, period=turn)
        values = np.empty_like(sorted_values)
        values[:, order] = sorted_values
        at_nodes, at_checks = values[:, :FIT_POINTS], values[:, FIT_POINTS:]
        batch = _pin_ends(_project(at_nodes, nodes, terms), at_checks[:, 0], at_checks[:, -1])
        fitted = batch @ chebyshev.chebvander(checks, terms - 1).T
        worst = max(worst, float(np.abs(fitted - at_checks).max()))
        if turn is not None:
            batch[:, 0] = (batch[:, 0] + turn // 2) % turn - turn // 2
        coefficients[index] = batch
    largest = np.abs(coefficients).max(axis=0)
    wide = int(np.flatnonzero(largest > WIDEST_NARROW).max(initial=-1)) + 1
    if largest.max() > np.iinfo(np.int32).max:
        raise OverflowError("a coefficient does not fit in 32 bits")
    return Series(start, piece_days, terms, wide, coefficients, worst)


def evaluate(series: Series, when: Array) -> Array:
    position = (when - series.start) / series.piece_days
    piece = np.minimum(np.floor(position).astype(int), len(series.coefficients) - 1)
    basis = chebyshev.chebvander(2 * (position - piece) - 1, series.terms - 1)
    return np.asarray(np.einsum("ij,ij->i", basis, series.coefficients[piece]))


def to_bytes(series: Series) -> bytes:
    """Little-endian, term by term: the first term of every piece, then the second, and so on.

    Neighbouring pieces have similar terms, so this order compresses better.
    """
    wide, narrow = np.split(series.coefficients.T, [series.wide])
    return wide.astype("<i4").tobytes() + narrow.astype("<i2").tobytes()


def from_bytes(data: bytes, series: Series) -> Whole:
    pieces = len(series.coefficients)
    split = pieces * series.wide
    wide = np.frombuffer(data, "<i4", split).reshape(-1, pieces)
    narrow = np.frombuffer(data, "<i2", offset=4 * split).reshape(-1, pieces)
    return np.vstack([wide, narrow]).T.astype(np.int64)


def _project(at_nodes: Array, nodes: Array, terms: int) -> Array:
    """The first Chebyshev coefficients of the polynomial through every fitting point."""
    weights = 2 * chebyshev.chebvander(nodes, terms - 1) / FIT_POINTS
    weights[:, 0] /= 2
    return np.asarray(at_nodes @ weights)


def _pin_ends(fitted: Array, first: Array, last: Array) -> Whole:
    """Rounds, then sets the first two terms so that each piece starts where the last one ended.

    At the ends every T_k is 1 or -1, so the end values are plain sums. Even end values keep
    both halves whole.
    """
    pinned = np.rint(fitted).astype(np.int64)
    start = 2 * np.rint(first / 2).astype(np.int64)
    end = 2 * np.rint(last / 2).astype(np.int64)
    pinned[:, 0] = (start + end) // 2 - pinned[:, 2::2].sum(axis=1)
    pinned[:, 1] = (end - start) // 2 - pinned[:, 3::2].sum(axis=1)
    return pinned
