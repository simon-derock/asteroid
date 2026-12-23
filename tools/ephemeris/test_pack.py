"""Checks the committed pack against the kernel. Skipped where the kernel is not available."""

import hashlib
import json
from typing import Any

import numpy as np
import pytest
from build_pack import DAYS, OUTPUT, SETTINGS, START_JD, build_one
from positions import FULL_CIRCLE_MAS, MAS_PER_RADIAN, TARGETS, Array, Positions, find_kernel
from series import Series, evaluate, from_bytes, to_bytes
from skyfield.api import load, load_file
from skyfield.framelib import ecliptic_frame

KERNEL = find_kernel()
MANIFEST: dict[str, Any] = json.loads((OUTPUT / "manifest.json").read_text(encoding="utf-8"))
DATA = (OUTPUT / MANIFEST["file"]).read_bytes()
LAYOUT = {entry["name"]: entry for entry in MANIFEST["series"]}

needs_kernel = pytest.mark.skipif(KERNEL is None, reason="needs .cache/de440s.bsp")


@pytest.fixture(scope="module")
def positions() -> Positions:
    assert KERNEL is not None
    return Positions(KERNEL)


def committed(name: str) -> tuple[bytes, Series]:
    entry = LAYOUT[name]
    pieces, terms, wide = entry["pieces"], entry["terms"], entry["wideTerms"]
    size = pieces * (4 * wide + 2 * (terms - wide))
    data = DATA[entry["byteOffset"] : entry["byteOffset"] + size]
    empty = np.zeros((pieces, terms), dtype=np.int64)
    shape = Series(START_JD, entry["pieceDays"], terms, wide, empty, entry["maxError"])
    return data, Series(
        START_JD, entry["pieceDays"], terms, wide, from_bytes(data, shape), entry["maxError"]
    )


def skyfield_longitude(body: str, tt: Array) -> Array:
    """The same longitude by another route: Skyfield's own frame, with its nutation removed."""
    kernel = load_file(str(KERNEL))
    t = load.timescale(builtin=True).tt_jd(tt)
    seen = kernel["earth"].at(t).observe(kernel[TARGETS[body]]).apparent(deflectors=())
    _, longitude, _ = seen.frame_latlon(ecliptic_frame)
    return np.asarray((longitude.radians - t._nutation_angles_radians[0]) * MAS_PER_RADIAN)


def largest_gap(found: Array, expected: Array) -> float:
    half = FULL_CIRCLE_MAS / 2
    return float(np.abs((found - expected + half) % FULL_CIRCLE_MAS - half).max())


def test_the_manifest_describes_the_file() -> None:
    """EPH-006, DATA-001"""
    assert MANIFEST["bytes"] == len(DATA)
    assert MANIFEST["sha256"] == hashlib.sha256(DATA).hexdigest()
    for field in ("version", "origin", "licence", "range"):
        assert MANIFEST[field]


def test_the_pack_is_at_most_one_mebibyte() -> None:
    """BUD-005"""
    assert len(DATA) <= 1024 * 1024


@pytest.mark.parametrize("body", SETTINGS)
def test_the_largest_fitting_error_is_a_tenth_of_the_budget(body: str) -> None:
    """BUD-001"""
    assert LAYOUT[body]["maxError"] <= 10


@needs_kernel
@pytest.mark.parametrize("body", SETTINGS)
def test_the_pack_holds_longitude_without_nutation(body: str) -> None:
    """EPH-004, EPH-008"""
    tt = START_JD + np.random.default_rng(7).uniform(0, DAYS, 1500)
    gap = largest_gap(evaluate(committed(body)[1], tt), skyfield_longitude(body, tt))
    assert gap <= LAYOUT[body]["maxError"] * 1.05


@needs_kernel
def test_delta_t_follows_the_reference_within_5_ms(positions: Positions) -> None:
    """TIME-004"""
    ut1 = START_JD + np.random.default_rng(8).uniform(0, DAYS, 50_000)
    gap = evaluate(committed("deltaT")[1], ut1) - positions.delta_t(ut1) * 1000
    assert np.abs(gap).max() <= 5


@needs_kernel
@pytest.mark.parametrize("name", ["saturn", "deltaT"])
def test_a_new_build_gives_the_same_bytes(positions: Positions, name: str) -> None:
    """EPH-001"""
    assert to_bytes(build_one(positions, name)) == committed(name)[0]
