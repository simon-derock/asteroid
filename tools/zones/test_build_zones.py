"""Checks the built zone file, not only the code that builds it.

Python's own zoneinfo module reads the same installed files with different code. Agreement shows
that both readers are right. It says nothing about whether the IANA data is right.
"""

import hashlib
import json
from datetime import UTC, date, datetime
from itertools import pairwise
from pathlib import Path
from zoneinfo import ZoneInfo

import pytest
from build_zones import (
    DAY,
    TARGET,
    Change,
    build,
    changes_from_rule,
    check_spacing,
    read_compiled,
    read_names,
    rule_day,
    seconds_at,
)
from make_zone_samples import SAMPLES, build_samples

DATA = json.loads((TARGET / "zones.json").read_bytes())
MANIFEST = json.loads((TARGET / "manifest.json").read_bytes())


def periods(line: str) -> list[tuple[int, int]]:
    """Decodes one line of the file into (start, offset) pairs."""
    offsets, order, gaps = line.split("|")
    table = [int(text, 36) for text in offsets.split()]
    wall = DATA["start"]
    found = [(DATA["start"], table[0])]
    for digit, gap in zip(order, gaps.split(), strict=True):
        wall += int(gap, 36)
        found.append((wall - found[-1][1], table[int(digit, 36)]))
    return found


def offset_in_python(zone: ZoneInfo, at: int) -> float:
    offset = datetime.fromtimestamp(at, zone).utcoffset()
    assert offset is not None
    return offset.total_seconds()


def test_data_001_manifest_describes_the_file() -> None:
    """DATA-001 the file has a licence, an origin, a version and a hash."""
    content = (TARGET / "zones.json").read_bytes()
    assert MANIFEST["sha256"] == hashlib.sha256(content).hexdigest()
    assert MANIFEST["bytes"] == len(content)
    assert MANIFEST["version"] == DATA["version"]
    assert MANIFEST["zones"] == len(DATA["zones"])
    assert MANIFEST["links"] == len(DATA["links"])
    assert (MANIFEST["firstDate"], MANIFEST["lastDate"]) == ("1900-01-01", "2099-12-31")
    assert MANIFEST["licence"] == "Public domain"


def test_time_001_two_builds_are_identical() -> None:
    """TIME-001 the same zone data always gives the same bytes, and they are the ones stored."""
    first = build()
    assert build() == first
    if json.loads(first["manifest.json"])["sourceSha256"] != MANIFEST["sourceSha256"]:
        pytest.skip("this machine has another version of the zone data")
    for name, content in first.items():
        assert (TARGET / name).read_bytes() == content
    assert SAMPLES.read_text() == build_samples()


@pytest.mark.parametrize("part", range(8))
def test_time_001_every_zone_agrees_with_python(part: int) -> None:
    """TIME-001 every zone matches just before and at each change, and every three days between."""
    for name in sorted(DATA["zones"])[part::8]:
        zone = ZoneInfo(name)
        found = periods(DATA["zones"][name])
        for (_, old), (start, new) in pairwise(found):
            assert old != new, name
            assert offset_in_python(zone, start - 1) == old, (name, start)
            assert offset_in_python(zone, start) == new, (name, start)
        # A change missing from the file would show between the ones it has.
        ends = [start for start, _ in found[1:]] + [DATA["end"]]
        for (start, offset), end in zip(found, ends, strict=True):
            for at in range(start, end, 3 * DAY):
                assert offset_in_python(zone, at) == offset, (name, at)


@pytest.mark.parametrize(
    ("month", "week", "weekday", "expected"),
    [
        (3, 2, 0, date(2026, 3, 8)),
        (11, 1, 0, date(2026, 11, 1)),
        (10, 5, 0, date(2026, 10, 25)),
        (3, 5, 0, date(2026, 3, 29)),
        (2, 5, 6, date(2026, 2, 28)),
        (2, 4, 0, date(2026, 2, 22)),
        (12, 5, 4, date(2026, 12, 31)),
    ],
)
def test_rule_days(month: int, week: int, weekday: int, expected: date) -> None:
    """Expected dates come from Python's calendar module. The rule counts weeks from 1."""
    assert rule_day(2026, month, week, weekday) == seconds_at(expected)


def test_rule_with_hours_outside_the_day() -> None:
    """Nuuk moves its clock at 23:00 on the Saturday before the last Sunday of March."""
    change = changes_from_rule("<-02>2<-01>,M3.5.0/-1,M10.5.0/0", 2026)[0]
    assert change == Change(int(datetime(2026, 3, 29, 1, tzinfo=UTC).timestamp()), -3600)


def test_unknown_input_is_refused() -> None:
    with pytest.raises(ValueError, match="unknown form of rule"):
        changes_from_rule("EST5EDT,J60,J300", 2026)
    with pytest.raises(ValueError, match="TZif"):
        read_compiled(b"not a zone file")
    with pytest.raises(ValueError, match="version"):
        read_names("Z Etc/UTC 0 - UTC")
    with pytest.raises(ValueError, match="not a zone"):
        read_names("# version 2026f\nZ Etc/UTC 0 - UTC\nL Etc/Nowhere Nowhere")


def test_time_002_changes_too_close_together_are_refused() -> None:
    """TIME-002 the app offers two instants for a repeated time, so there may never be three."""
    check_spacing(0, [Change(0, 3600), Change(7201, 0)])
    with pytest.raises(ValueError, match="too close"):
        check_spacing(0, [Change(0, 3600), Change(7200, 0)])


def test_time_001_old_names_lead_to_zones() -> None:
    assert DATA["links"]["Asia/Calcutta"] == "Asia/Kolkata"
    assert not set(DATA["links"]) & set(DATA["zones"])
    assert set(DATA["links"].values()) <= set(DATA["zones"])


def test_no_file_is_left_out() -> None:
    """Every zone file installed here is in the data, apart from two that copy a local setting.

    Some systems also hold every zone again in posix/, and in right/ with leap seconds counted.
    """
    root = Path("/usr/share/zoneinfo")
    installed = {
        str(path.relative_to(root))
        for path in root.rglob("*")
        if path.relative_to(root).parts[0] not in ("posix", "right")
        and path.is_file()
        and path.read_bytes()[:4] == b"TZif"
    }
    known = set(DATA["zones"]) | set(DATA["links"])
    assert installed - known <= {"localtime", "posixrules"}
