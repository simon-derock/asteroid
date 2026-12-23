"""Writes src/units/zone-samples.txt: answers from Python's zoneinfo for the TypeScript tests.

Run after build_zones.py: .venv/bin/python tools/zones/make_zone_samples.py

A line with one word names a zone. The lines after it belong to that zone:

at <instant> <local time> <offset>      an instant and what a clock there showed
local <local time> <kind> <instants>    a local time and every instant it can mean

Instants and offsets are in seconds. A skipped time has the instant it means with the old offset,
then the one with the new offset. Half of the samples lie near a clock change, because random ones
almost never do. The builder only says where to look. Every answer is Python's.
"""

import json
import random
from datetime import datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

from build_zones import DAY, FIRST_DATE, LAST_DATE, SOURCE, TARGET, read_zone, seconds_at

SAMPLES = Path(__file__).parents[2] / "src" / "units" / "zone-samples.txt"
SEED = 20261224
EPOCH = datetime(1970, 1, 1)
FIRST_WALL = seconds_at(FIRST_DATE)
LAST_WALL = seconds_at(LAST_DATE) + DAY - 1
# Most clock changes move the clock by an hour or less, so this lands inside many of them.
NEAR = 3600


def offset_at(at: int, zone: ZoneInfo) -> int:
    offset = datetime.fromtimestamp(at, zone).utcoffset()
    assert offset is not None
    return round(offset.total_seconds())


def text_of(wall: int) -> str:
    return (EPOCH + timedelta(seconds=wall)).isoformat()


def meanings(wall: int, zone: ZoneInfo) -> str:
    """Every instant that a clock in the zone can mean by `wall`, by the fold rule of PEP 495."""
    local = (EPOCH + timedelta(seconds=wall)).replace(tzinfo=zone)
    # Fold 0 reads a repeated or skipped time with the offset before the change, fold 1 after it.
    old, new = (round(local.replace(fold=fold).timestamp()) for fold in (0, 1))
    if old == new:
        return f"one {old}"
    return f"{'repeated' if old < new else 'skipped'} {old} {new}"


def samples_of(name: str, pick: random.Random) -> list[str]:
    zone = ZoneInfo(name)
    changes = [change.at for change in read_zone((SOURCE / name).read_bytes()).changes]
    # Two days inside the range, so that every sample is a local date the app accepts.
    inside = (FIRST_WALL + 2 * DAY, LAST_WALL - 2 * DAY)
    near = [at for at in changes if inside[0] < at < inside[1]] or [0]
    instants = [pick.randint(*inside) for _ in range(2)]
    instants += [pick.choice(near) + pick.randint(-NEAR, NEAR) for _ in range(2)]
    lines = [name]
    for at in instants:
        offset = offset_at(at, zone)
        shown = datetime.fromtimestamp(at, zone).replace(tzinfo=None).isoformat()
        lines.append(f"at {at} {shown} {offset}")
    walls = [pick.randint(*inside)]
    for _ in range(2):
        at = pick.choice(near)
        # Between the two readings of the clock at the change, give or take a few minutes.
        old, new = sorted((offset_at(at - 1, zone), offset_at(at, zone)))
        walls.append(at + pick.randint(old - 300, new + 300))
    lines += [f"local {text_of(wall)} {meanings(wall, zone)}" for wall in walls]
    return lines


def build_samples() -> str:
    data = json.loads((TARGET / "zones.json").read_bytes())
    pick = random.Random(SEED)
    lines = [f"version {data['version']}"]
    for name in data["zones"]:
        lines += samples_of(name, pick)
    return "\n".join(lines) + "\n"


if __name__ == "__main__":
    SAMPLES.write_text(build_samples())
    print(f"{SAMPLES.name}: {SAMPLES.stat().st_size / 1024:.1f} KiB")
