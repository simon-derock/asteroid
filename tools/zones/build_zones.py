"""Builds data/zones/zones.json and its manifest from the zone files installed on this machine.

Run: .venv/bin/python tools/zones/build_zones.py

The compiled files hold every change up to 2037 and a rule for the years after it. This tool
writes the rule out as plain changes up to 2099, so the app needs no calendar rules of its own.

Each zone becomes one line, "offsets|order|gaps", with numbers in base 36:

offsets  the zone's different offsets from UTC in seconds, starting with the one in use first
order    for each change, the position in `offsets` of the new offset, as one digit
gaps     for each change, the seconds on the wall clock since the change before it. Both are
         read just before the clock is moved. The first counts from the start of the data.

Wall-clock gaps are the same in every place that shares a rule, which makes the file compress well.
"""

import gzip
import hashlib
import json
import re
import struct
from datetime import UTC, date, datetime
from itertools import pairwise
from pathlib import Path
from typing import NamedTuple

SOURCE = Path("/usr/share/zoneinfo")
TARGET = Path(__file__).parents[2] / "data" / "zones"
FIRST_DATE = date(1900, 1, 1)
LAST_DATE = date(2099, 12, 31)

DAY = 86_400


def seconds_at(day: date) -> int:
    """Seconds from 1970-01-01 to the start of a day, both read on the same clock."""
    return (day - date(1970, 1, 1)).days * DAY


# The panchangam looks up to 35 days back for the start of a Tamil month and a few days ahead for
# the end of a tithi, so the data reaches past the range that users can enter.
WINDOW_START = seconds_at(date(1899, 11, 1))
WINDOW_END = seconds_at(date(2100, 2, 1))


class Change(NamedTuple):
    """From `at`, in UTC seconds, clocks are `offset` seconds ahead of UTC."""

    at: int
    offset: int


class Zone(NamedTuple):
    first_offset: int
    changes: list[Change]


class Names(NamedTuple):
    version: str
    zones: list[str]
    links: dict[str, str]


def read_names(text: str) -> Names:
    """Reads the version, the zone names and the links from the text of tzdata.zi."""
    lines = text.splitlines()
    version = re.fullmatch(r"# version (\S+)", lines[0])
    if not version:
        raise ValueError(f"no version in the first line: {lines[0]}")
    fields = [line.split() for line in lines]
    zones = sorted(row[1] for row in fields if row[0] == "Z")
    links = {row[2]: row[1] for row in sorted(fields) if row[0] == "L"}
    if lost := {name: target for name, target in links.items() if target not in zones}:
        raise ValueError(f"links to something that is not a zone: {lost}")
    return Names(version[1], zones, links)


def read_compiled(data: bytes) -> tuple[int, list[Change], str]:
    """Reads a TZif file (RFC 9636): the first offset, every listed change, and the final rule."""
    if data[:4] != b"TZif" or data[4:5] < b"2":
        raise ValueError("not a TZif file of version 2 or later")

    def counts(start: int) -> tuple[int, ...]:
        return struct.unpack(">6l", data[start + 20 : start + 44])

    # The first block repeats the data in 32 bits. Skip it.
    ut_flags, wall_flags, leaps, times, types, letters = counts(0)
    start = 44 + times * 5 + types * 6 + letters + leaps * 8 + wall_flags + ut_flags
    ut_flags, wall_flags, leaps, times, types, letters = counts(start)
    if leaps:
        raise ValueError("the file counts leap seconds")
    start += 44
    moments = struct.unpack(f">{times}q", data[start : start + times * 8])
    start += times * 8
    kinds = data[start : start + times]
    start += times
    offsets = [
        struct.unpack(">l", data[start + 6 * i : start + 6 * i + 4])[0] for i in range(types)
    ]
    start += types * 6 + letters + wall_flags + ut_flags
    rule = data[start:].decode("ascii").strip("\n")
    changes = [Change(at, offsets[kind]) for at, kind in zip(moments, kinds, strict=True)]
    return offsets[0], changes, rule


NAME = r"(?:<[-+\w]+>|[A-Za-z]+)"
TIME = r"[-+]?\d+(?::\d+){0,2}"
DAY_OF_YEAR = rf"M(\d+)\.(\d)\.(\d)(?:/({TIME}))?"
RULE = re.compile(rf"{NAME}({TIME})(?:{NAME}({TIME})?,{DAY_OF_YEAR},{DAY_OF_YEAR})?")


def seconds_of(text: str) -> int:
    sign = -1 if text.startswith("-") else 1
    hours, minutes, seconds = [*map(int, text.lstrip("+-").split(":")), 0, 0][:3]
    return sign * (hours * 3600 + minutes * 60 + seconds)


def rule_day(year: int, month: int, week: int, weekday: int) -> int:
    """The start of, say, the second Sunday of March. Week 5 is the last. Sunday is 0."""
    first = date(year, month, 1)
    first_match = 1 + (weekday - first.isoweekday()) % 7
    days = [first_match + 7 * i for i in range(5)]
    next_month = date(year + month // 12, month % 12 + 1, 1)
    fitting = [day for day in days if day <= (next_month - first).days]
    return seconds_at(date(year, month, fitting[min(week, len(fitting)) - 1]))


def changes_from_rule(rule: str, first_year: int) -> list[Change]:
    """Writes out a POSIX rule such as "EST5EDT,M3.2.0,M11.1.0" up to the end of the window."""
    match = RULE.fullmatch(rule)
    if not match:
        raise ValueError(f"unknown form of rule: {rule}")
    # POSIX counts offsets to the west.
    standard = -seconds_of(match[1])
    if match[3] is None:
        return []
    summer = -seconds_of(match[2]) if match[2] else standard + 3600
    to_summer, to_standard = match.group(3, 4, 5, 6), match.group(7, 8, 9, 10)
    changes = []
    for year in range(first_year, LAST_DATE.year + 2):
        for (month, week, weekday, time), old, new in (
            (to_summer, standard, summer),
            (to_standard, summer, standard),
        ):
            wall = rule_day(year, int(month), int(week), int(weekday)) + seconds_of(time or "2")
            changes.append(Change(wall - old, new))
    return sorted(changes)


def read_zone(data: bytes) -> Zone:
    """Every change of offset inside the window. Changes of name alone are left out."""
    offset, listed, rule = read_compiled(data)
    last = listed[-1].at if listed else WINDOW_START
    first_year = datetime.fromtimestamp(last, UTC).year
    later = [change for change in changes_from_rule(rule, first_year) if change.at > last]
    first_offset = offset
    changes: list[Change] = []
    for change in [*listed, *later]:
        if change.at <= WINDOW_START:
            first_offset = change.offset
        elif change.at < WINDOW_END and change.offset != offset:
            changes.append(change)
        offset = change.offset
    check_spacing(first_offset, changes)
    return Zone(first_offset, changes)


def check_spacing(first_offset: int, changes: list[Change]) -> None:
    """Changes must be so far apart that no local time can happen three times."""
    offsets = [first_offset, *(change.offset for change in changes)]
    jumps = [abs(new - old) for old, new in pairwise(offsets)]
    for i in range(1, len(changes)):
        if changes[i].at - changes[i - 1].at <= jumps[i - 1] + jumps[i]:
            raise ValueError(f"two changes are too close: {changes[i - 1]}, {changes[i]}")


DIGITS = "0123456789abcdefghijklmnopqrstuvwxyz"


def base36(value: int) -> str:
    if value < 0:
        return "-" + base36(-value)
    rest, last = divmod(value, 36)
    return (base36(rest) if rest else "") + DIGITS[last]


def encode(zone: Zone) -> str:
    offsets = [zone.first_offset]
    order = ""
    gaps = []
    old_offset = zone.first_offset
    previous_wall = WINDOW_START
    for change in zone.changes:
        if change.offset not in offsets:
            offsets.append(change.offset)
        order += DIGITS[offsets.index(change.offset)]
        wall = change.at + old_offset
        gaps.append(base36(wall - previous_wall))
        previous_wall = wall
        old_offset = change.offset
    return f"{' '.join(map(base36, offsets))}|{order}|{' '.join(gaps)}"


def as_json(value: object) -> bytes:
    """One entry per line, so that a new version of the data shows what changed in a diff."""
    return (json.dumps(value, indent=0, separators=(",", ":")) + "\n").encode()


def build() -> dict[str, bytes]:
    """The content of each output file. It depends only on the installed zone data."""
    source = (SOURCE / "tzdata.zi").read_bytes()
    names = read_names(source.decode())
    zones = {name: encode(read_zone((SOURCE / name).read_bytes())) for name in names.zones}
    data = as_json(
        {
            "version": names.version,
            "start": WINDOW_START,
            "end": WINDOW_END,
            "zones": zones,
            "links": names.links,
        }
    )
    manifest = {
        "file": "zones.json",
        "version": names.version,
        "origin": "https://www.iana.org/time-zones",
        "sourceFile": "tzdata.zi",
        "sourceSha256": hashlib.sha256(source).hexdigest(),
        "licence": "Public domain",
        "firstDate": FIRST_DATE.isoformat(),
        "lastDate": LAST_DATE.isoformat(),
        "zones": len(zones),
        "links": len(names.links),
        "bytes": len(data),
        "sha256": hashlib.sha256(data).hexdigest(),
    }
    return {"zones.json": data, "manifest.json": (json.dumps(manifest, indent=2) + "\n").encode()}


def main() -> None:
    TARGET.mkdir(parents=True, exist_ok=True)
    for name, content in build().items():
        (TARGET / name).write_bytes(content)
        packed = len(gzip.compress(content, 9, mtime=0))
        print(f"{name}: {len(content) / 1024:.1f} KiB, {packed / 1024:.1f} KiB with gzip")


if __name__ == "__main__":
    main()
