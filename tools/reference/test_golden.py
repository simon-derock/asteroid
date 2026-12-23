"""The stored golden files. The slow ones are compared by `python -m reference --check`."""

import json

import pytest

from reference.golden import FOLDER, NAMES, NEEDS_NO_SKY, NEEDS_SKY, matches_file
from reference.layout import dump
from reference.sky import Sky

QUICK = ("orientation", "limbs-2026", "tamil-dates-2026-2027", "lagnam", "houses")


@pytest.mark.parametrize("name", QUICK)
def test_a_fresh_calculation_gives_the_stored_values(sky: Sky, name: str) -> None:
    assert matches_file(name, NEEDS_SKY[name](sky))


@pytest.mark.parametrize("name", NEEDS_NO_SKY)
def test_a_fresh_calculation_without_the_sky_gives_the_stored_values(name: str) -> None:
    assert matches_file(name, NEEDS_NO_SKY[name]())


@pytest.mark.parametrize("name", NAMES)
def test_every_file_says_where_it_comes_from(name: str) -> None:
    text = (FOLDER / f"{name}.json").read_text("utf-8")
    stored = json.loads(text)
    assert dump(stored) == text
    for field in ("describes", "generator", "versions", "definitions", "units", "tolerance"):
        assert field in stored
    if name in NEEDS_SKY:
        assert len(stored["kernel"]["sha256"]) == 64


def test_no_other_file_is_in_the_folder() -> None:
    assert {path.stem for path in FOLDER.glob("*.json")} == set(NAMES)


def test_near_sun_rows_are_marked_only_behind_the_disc() -> None:
    stored = json.loads((FOLDER / "positions-near-sun.json").read_text("utf-8"))
    hidden = [row for row in stored["rows"] if row[6]]
    assert len(hidden) == 10
    assert all(row[5] < 980_000 for row in hidden)
