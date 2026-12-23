"""Checks that the generated tables and self-check values are what the tools write now."""

import json

import build_pack
import pytest
from build_self_check import self_check
from build_tables import OUTPUT, nutation_table, orbit_table
from positions import Positions, find_kernel

KERNEL = find_kernel()

needs_kernel = pytest.mark.skipif(KERNEL is None, reason="needs .cache/de440s.bsp")


def test_the_nutation_table_is_up_to_date() -> None:
    """CHART-001"""
    assert (OUTPUT / "nutation-terms.ts").read_text(encoding="utf-8") == nutation_table()


@needs_kernel
def test_the_orbit_table_is_up_to_date() -> None:
    """EPH-003"""
    assert KERNEL is not None
    assert (OUTPUT / "orbits.ts").read_text(encoding="utf-8") == orbit_table(Positions(KERNEL))


@needs_kernel
def test_the_self_check_values_are_up_to_date() -> None:
    """EPH-002"""
    assert KERNEL is not None
    committed = json.loads((build_pack.OUTPUT / "self-check.json").read_text(encoding="utf-8"))
    assert self_check(KERNEL) == committed
