"""Checks the pack in the repository, so it needs neither the raw answers nor the network."""

import gzip
import hashlib
import json
import re
from datetime import date
from typing import Any

import numpy as np
from build_people import SIGN_CHARACTERS, SLOTS, TARGET, written
from day_features import D9_PART, SIGN, Positions, julian_day
from select_people import grown_up, in_script, read_occupations, read_removed

CONTENT = (TARGET / "people.json").read_bytes()
PACK = json.loads(CONTENT)
PEOPLE: list[list[Any]] = PACK["people"]
MANIFEST = json.loads((TARGET / "manifest.json").read_bytes())
FIRST_IN_SMALL_KERNEL = "1850-01-01"


def test_data_001_the_manifest_describes_the_file() -> None:
    """DATA-001"""
    assert MANIFEST["sha256"] == hashlib.sha256(CONTENT).hexdigest()
    assert MANIFEST["bytes"] == len(CONTENT)
    assert MANIFEST["version"] == PACK["version"]
    assert MANIFEST["people"]["total"] == len(PEOPLE)
    assert [source["licence"] for source in MANIFEST["sources"]] == [
        "CC0-1.0",
        "Free to use, no fee",
    ]
    assert all(source["origin"].startswith("https://") for source in MANIFEST["sources"])


def test_the_pack_is_small_enough() -> None:
    assert len(gzip.compress(CONTENT, 9)) <= 700 * 1024


def test_the_file_has_one_line_for_each_person_in_order_of_birth() -> None:
    assert written(PACK["works"], PEOPLE) == CONTENT
    order = [(row[3], row[0]) for row in PEOPLE]
    assert order == sorted(order)


def test_data_004_every_row_is_complete() -> None:
    """DATA-004"""
    today = date.fromisoformat(MANIFEST["date"])
    numbers = [row[0] for row in PEOPLE]
    assert len(numbers) == len(set(numbers))
    known = {(occupation.ta, occupation.en) for occupation in read_occupations()}
    assert {tuple(work) for work in PACK["works"]} <= known
    for number, ta, en, born, group, editions, works, signs in PEOPLE:
        assert number > 0
        assert ta and en and in_script(ta), en
        assert ta == ta.strip() and en == en.strip()
        assert "(" not in ta + en, en
        assert grown_up(date.fromisoformat(born), [], today)
        assert born[4:] != "-01-01"
        assert (
            editions
            >= MANIFEST["fewestLanguageEditions"][
                {"t": "tamil", "i": "indian", "w": "world"}[group]
            ]
        )
        assert 1 <= len(works) <= 2
        assert all(0 <= work < len(PACK["works"]) for work in works)
        assert re.fullmatch(f"[{SIGN_CHARACTERS}]{{{len(SLOTS)}}}", signs)


def test_fame_007_nobody_on_the_removal_list_is_in_the_pack() -> None:
    """FAME-007"""
    assert not read_removed() & {f"Q{row[0]}" for row in PEOPLE}


def test_fame_003_every_sign_holds_at_noon_utc_on_the_day_of_birth(positions: Positions) -> None:
    """FAME-003 noon in UTC falls on the day of birth in every zone, wherever the birthplace is."""
    rows = [row for row in PEOPLE if row[3] >= FIRST_IN_SMALL_KERNEL]
    noon = np.array([julian_day(date.fromisoformat(row[3])) for row in rows]) + 0.5
    checked = 0
    for slot, (chart, body) in enumerate(SLOTS):
        longitude = positions.sidereal(body, noon)
        # All 108 parts of D9 follow each other through the signs, starting from Mesham.
        parts = longitude // SIGN if chart == "D1" else longitude // D9_PART % 12
        told = np.array([SIGN_CHARACTERS.index(row[7][slot]) for row in rows])
        assert ((told == 0) | (told == parts + 1)).all(), (chart, body)
        checked += int((told > 0).sum())
    assert checked > 10 * len(rows)


def test_fame_003_the_slow_planets_are_known_for_nearly_everyone() -> None:
    """FAME-003 a mistake in the calendar or the zones would show as missing signs."""
    assert set(MANIFEST["certain"]) == {f"{chart} {body}" for chart, body in SLOTS}
    for body in ("jupiter", "saturn", "rahu"):
        assert MANIFEST["certain"][f"D1 {body}"] > 0.95


def test_the_app_reads_the_slots_in_the_same_order() -> None:
    text = (TARGET.parents[1] / "src" / "fame" / "people.ts").read_text()
    assert re.findall(r'\{ chart: "(D\d)", body: "(\w+)" \}', text) == SLOTS
