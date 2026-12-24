"""Checks the builder on a small made-up set of files, and the stored file for impossible data."""

import hashlib
import json
import math
import subprocess
import zipfile
from collections import Counter
from pathlib import Path

import pytest
from build_places import (
    BASE,
    DIGITS,
    TARGET,
    ZONES,
    AltName,
    Town,
    build,
    consonants,
    in_digits,
    is_latin,
    is_same,
    is_tamil,
    likeness,
    other_names,
    tamil_name,
)

DATA = json.loads((TARGET / "places.json").read_bytes())
MANIFEST = json.loads((TARGET / "manifest.json").read_bytes())
ZONE_DATA = json.loads(ZONES.read_bytes())


def row(
    key: int,
    name: str,
    at: tuple[float, float],
    areas: str,
    people: int = 0,
    kind: str = "PPL",
    zone: str = "Asia/Kolkata",
) -> str:
    country, state, district, taluk = [*areas.split("."), "", "", ""][:4]
    group = "A" if kind.startswith("ADM") else "P"
    codes = [group, kind, country, "", state, district, taluk, ""]
    spot = [str(at[0]), str(at[1])]
    return "\t".join(
        [str(key), name, name, "", *spot, *codes, str(people), "", "0", zone, "2026-01-01"]
    )


INDIA = [
    row(1, "Madurai", (9.919, 78.1195), "IN.25.623.1", 1_465_625, "PPLA2"),
    row(2, "Pudur", (9.95, 78.15), "IN.25.623.1"),
    row(3, "Pudur", (9.951, 78.151), "IN.25.623.1"),  # The same village again, 150 m away.
    row(4, "Pudur", (9.99, 78.15), "IN.25.623.1"),  # Another one, 4 km away.
    row(5, "Old Fort", (9.95, 78.1), "IN.25.623.1", kind="PPLQ"),
    row(6, "Lost", (12.95, 78.1), "IN.25.623.1"),
    row(7, "Broken", (99, 78.1), "IN.25.623.1"),
    row(8, "No Zone", (9.95, 78.1), "IN.25.623.1", zone="Factory"),
    row(15, "Pudur DUPLICATE OF https://example.org", (9.95, 78.1), "IN.25.623.1"),
    row(9, "Puducherry", (11.934, 79.83), "IN.22.635.1", 657_209, "PPLA"),
    row(10, "Near Puducherry", (11.95, 79.8), "IN.22"),
    row(11, "Really in Kerala", (12.03, 75.23), "IN.22"),
    row(12, "Kochi", (9.94, 76.26), "IN.13", 600_000),
    row(13, "Tiny in Kerala", (9.95, 76.3), "IN.13"),
    row(14, "Seat", (9.96, 78.2), "IN.25.600", 5_000_000, "PPLA2"),
    row(20, "Madurai", (9.9, 78.1), "IN.25.623.1", 0, "ADM3"),
    row(21, "Seat", (9.9, 78.1), "IN.25.600", 5_000_000, "ADM2"),
    row(22, "Melur", (10.03, 78.34), "IN.25.623.2", 0, "ADM3"),
    row(23, "Only One", (11.9, 79.8), "IN.22.635.1", 0, "ADM3"),
]
WORLD = [
    row(30, "London", (51.50853, -0.12574), "GB.ENG", 8_961_989, "PPLC", "Europe/London"),
    row(31, "Hamlet", (51.6, -0.2), "GB.ENG", 900, zone="Europe/London"),
    row(32, "Dhekelia", (34.984, 33.734), "GB.ENG", 10_000, zone="Asia/Nicosia"),
    row(33, "Larnaca", (34.92, 33.63), "CY.03", 50_000, zone="Asia/Nicosia"),
    row(34, "Reading", (51.456, -0.971), "GB.ENG", 200_000, zone="Asia/Kolkata"),
    row(35, "Jaffna", (9.66845, 80.00742), "LK.38", 600, zone="Asia/Colombo"),
    row(36, "Madurai", (9.919, 78.1195), "IN.25", 1_465_625),
]
NAMES = [
    "100\t1\tta\tமதுரை மாவட்டம்\t\t\t\t\t\t",
    "101\t1\ten\tMadura\t\t\t\t1\t\t",
    "102\t1\t\tKoodal Nagar\t\t\t\t\t\t",
    "103\t1\tfr\tMadourai\t\t\t\t\t\t",
    "104\t30\t\tLondres\t\t\t\t\t\t",
    "105\t30\tta\tஇலண்டன்\t\t\t\t\t\t",
    "106\t30\ten\tLondinium\t\t\t\t1\t\t",
]


LABELS = [
    ("2", "புதூர், மதுரை", "Point(78.15 9.95)"),
    ("4", "வேறு புதூர்", "Point(80.2 13.0)"),  # Another place, 300 km away.
    ("12", "கொச்சி தொகுதி", "Point(76.26 9.94)"),
    ("12", "மதுரை", "Point(76.26 9.94)"),  # The name of another town.
    ("22", "மேலூர் வட்டம்", ""),
    ("999", "எங்கோ", "Point(78 9)"),
]


@pytest.fixture
def folder(tmp_path: Path) -> Path:
    tables = {
        "IN.zip": ("IN.txt", INDIA),
        "cities500.zip": ("cities500.txt", WORLD),
        "alternateNamesV2.zip": ("alternateNamesV2.txt", NAMES),
    }
    for archive, (member, lines) in tables.items():
        with zipfile.ZipFile(tmp_path / archive, "w") as packed:
            info = zipfile.ZipInfo(member, (2026, 12, 23, 3, 53, 0))
            packed.writestr(info, "\n".join(lines) + "\n")
    countries = {"IN": "India", "GB": "United Kingdom", "CY": "Cyprus", "LK": "Sri Lanka"}
    (tmp_path / "countryInfo.txt").write_text(
        "#ISO\n"
        + "".join(
            "\t".join([code, "", "", "", name, *[""] * 11, str(900 + i)]) + "\n"
            for i, (code, name) in enumerate(countries.items())
        )
    )
    states = {"IN.25": "Tamil Nadu", "IN.22": "Puducherry", "IN.13": "Kerala", "GB.ENG": "England"}
    (tmp_path / "admin1CodesASCII.txt").write_text(
        "".join(
            f"{code}\t{name}\t{name}\t{800 + i}\n" for i, (code, name) in enumerate(states.items())
        )
    )
    (tmp_path / "admin2Codes.txt").write_text(
        "IN.25.623\tMadurai\tMadurai\t700\nIN.25.600\tSeat\tSeat district\t701\n"
        "IN.22.635\tPuducherry\tPuducherry\t702\nIN.13.1\tElsewhere\tElsewhere\t703\n"
    )
    rows = [
        {"geonames": {"value": key}, "ta": {"value": name}} | ({"at": {"value": at}} if at else {})
        for key, name, at in LABELS
    ]
    subprocess.run(
        ["zstd", "-q", "-o", str(tmp_path / "india-tamil-labels-0.json.zst")],
        input=json.dumps({"results": {"bindings": rows}}).encode(),
        check=True,
    )
    return tmp_path


def digits(text: str) -> list[int]:
    n = len(text) // 3
    return [
        sum(DIGITS.index(text[n * k + i]) * BASE ** (2 - k) for k in range(3)) for i in range(n)
    ]


def unpack(data: dict[str, list[str]]) -> list[tuple[str, tuple[str, ...], str, float, float]]:
    """A second reader of the format: name line, areas, zone, latitude and longitude."""
    areas: list[tuple[str, ...]] = []
    for line in data["areas"]:
        parent, english, _ = line.split("|")
        areas.append((*(areas[int(parent)] if parent else ()), english))
    north, east = digits("".join(data["latitude"])), digits("".join(data["longitude"]))
    found: list[tuple[str, tuple[str, ...], str, float, float]] = []
    for line in data["groups"]:
        area, zone, count, south, west = line.split("|")
        for _ in range(int(count)):
            i = len(found)
            latitude, longitude = (int(south) + north[i]) / 1000, (int(west) + east[i]) / 1000
            found.append((data["names"][i], areas[int(area)], zone, latitude, longitude))
    assert len(found) == len(data["names"]) == len(data["size"])
    return found


def test_data_004_the_builder_keeps_what_is_right(folder: Path) -> None:
    """DATA-004 wrong, repeated and abandoned entries are left out, and the rest is unchanged."""
    built = build(folder, folder)
    found = unpack(json.loads(built["places.json"]))
    assert [(line.split("|")[0], areas, zone) for line, areas, zone, _, _ in found] == [
        ("Larnaca", ("Cyprus",), "Asia/Nicosia"),
        ("Dhekelia", ("United Kingdom", "England"), "Asia/Nicosia"),
        ("London", ("United Kingdom", "England"), "Europe/London"),
        ("Reading", ("United Kingdom", "England"), "Europe/London"),
        ("Kochi", ("India", "Kerala"), "Asia/Kolkata"),
        ("Near Puducherry", ("India", "Puducherry"), "Asia/Kolkata"),
        ("Puducherry", ("India", "Puducherry", "Puducherry"), "Asia/Kolkata"),
        ("Seat", ("India", "Tamil Nadu", "Seat"), "Asia/Kolkata"),
        ("Madurai", ("India", "Tamil Nadu", "Madurai", "Madurai"), "Asia/Kolkata"),
        ("Pudur", ("India", "Tamil Nadu", "Madurai", "Madurai"), "Asia/Kolkata"),
        ("Pudur", ("India", "Tamil Nadu", "Madurai", "Madurai"), "Asia/Kolkata"),
        ("Jaffna", ("Sri Lanka",), "Asia/Colombo"),
    ]
    assert json.loads(built["manifest.json"])["checks"] == {
        "Tamil label added": 1,
        "Tamil label of a place elsewhere": 1,
        "Tamil label of another name": 1,
        "Tamil label that is no name": 1,
        "a remark instead of a name": 1,
        "far from their taluk": 1,
        "impossible coordinates": 1,
        "listed twice": 1,
        "no longer lived in": 1,
        "population of a whole district removed": 1,
        "read elsewhere": 5,
        "read in India": 14,
        "unknown zone": 1,
        "without a known state": 2,
        "wrong state": 1,
        "zone of another country replaced": 1,
    }


def test_data_001_builds_repeat_exactly(folder: Path) -> None:
    """DATA-001 the same downloads always give the same bytes and the date of the download."""
    built = build(folder, folder)
    assert build(folder, folder) == built
    manifest = json.loads(built["manifest.json"])
    assert manifest["version"] == "2026-12-23"
    assert manifest["sha256"] == hashlib.sha256(built["places.json"]).hexdigest()


def test_l10n_001_names_in_the_file(folder: Path) -> None:
    """L10N-001 a district gets the Tamil name of its town, and other languages are left out."""
    data = json.loads(build(folder, folder)["places.json"])
    assert "Madurai|மதுரை|Koodal Nagar" in data["names"]
    assert "London|இலண்டன்|Londinium" in data["names"]
    named = [line.partition("|")[2] for line in data["areas"] if "Madurai" in line]
    assert named == ["Madurai|மதுரை", "Madurai|மதுரை"]  # The district and its taluk.


def test_data_004_a_label_counts_only_for_the_same_spot(folder: Path) -> None:
    """DATA-004 a Tamil name from Wikidata is used when both sources mean one place."""
    names = json.loads(build(folder, folder)["places.json"])["names"]
    assert [line for line in names if line.startswith("Pudur")] == ["Pudur|புதூர்", "Pudur"]
    assert "Kochi" in names


def name(key: int, text: str, language: str = "ta", preferred: bool = False) -> AltName:
    return AltName(key, language, text, preferred, False, False)


def test_l10n_001_the_full_tamil_name_is_shown() -> None:
    """L10N-001 of several Tamil names, a preferred or else the fullest one is shown."""
    kovai = [name(1, "கோவை"), name(3, "கோயம்பத்தூர்"), name(2, "கோயம்புத்தூர்")]
    assert tamil_name("Coimbatore", kovai) == "கோயம்புத்தூர்"
    assert tamil_name("Coimbatore", [*kovai, name(9, "கோவை", preferred=True)]) == "கோவை"
    assert tamil_name("Chennai", [name(1, "Chennai"), name(2, "Madras", "en")]) == ""


def test_time_001_old_spellings_are_kept() -> None:
    """TIME-001 a place can be found by a common older name."""
    town = Town("1", "Chennai", 13, 80, "PPLA", ("IN", "IN.25"), 1, "Asia/Kolkata")
    names = [name(1, "Madras", "en"), name(2, "CHENNAI", "en"), name(3, "Chennai City", "")]
    assert other_names(town, "", names) == ["Madras"]


def test_time_001_nicknames_abroad_are_left_out() -> None:
    """TIME-001 "the" should not find New York."""
    names = [
        AltName(1, "en", "The Big Apple", False, True, False),
        AltName(2, "", "Nueva York", False, False, False),
        AltName(3, "en", "New Amsterdam", False, False, True),
    ]
    town = Town("1", "New York City", 40, -74, "PPL", ("US", "US.NY"), 1, "America/New_York")
    assert other_names(town, "", names) == ["New Amsterdam"]


def test_scripts_and_sounds() -> None:
    assert is_same("Kancheepuram", "Kānchipuram") and is_same("Thiruvallur", "Tiruvallur")
    assert not is_same("Karur", "Kuraiyur")
    assert is_latin("Đà Lạt") and is_latin("Xi\u2019an")
    assert not is_latin("Нови Сад") and not is_latin("123")
    assert is_tamil("புது தில்லி") and not is_tamil("Dakahliaa மாகாணம்")
    assert likeness("Gingee", "செஞ்சி") == 1 and likeness("Harihar", "ஹரிஹர்") == 1
    assert likeness("Fazilka", "தர்மபுரி") < 0.45 < likeness("Egmore", "எழும்பூர்")
    assert consonants("Coimbatore") == consonants("கோயம்புத்தூர்")


def test_digits_go_there_and_back() -> None:
    values = [0, 1, BASE - 1, BASE, BASE**2, BASE**3 - 1]
    assert digits(in_digits(values)) == values
    assert '"' not in DIGITS and "\\" not in DIGITS
    for wrong in (-1, BASE**3):
        with pytest.raises(ValueError):
            in_digits([0, wrong])


def test_data_001_manifest_describes_the_stored_file() -> None:
    """DATA-001 the stored file has an origin, a licence, a credit, a version and a hash."""
    content = (TARGET / "places.json").read_bytes()
    assert MANIFEST["sha256"] == hashlib.sha256(content).hexdigest()
    assert MANIFEST["bytes"] == len(content)
    assert MANIFEST["version"] == DATA["version"]
    assert MANIFEST["counts"]["places"] == len(DATA["names"])
    assert MANIFEST["licence"] == "CC BY 4.0"
    assert "geonames.org" in MANIFEST["credit"] and "creativecommons.org" in MANIFEST["credit"]


def test_data_004_the_stored_file_has_no_impossible_data() -> None:
    """DATA-004 coordinates, zones and names are usable, and no place is there twice."""
    found = unpack(DATA)
    zones = {*ZONE_DATA["zones"], *ZONE_DATA["links"]} - {"Factory"}
    assert {zone for _, _, zone, _, _ in found} <= zones
    assert all(abs(north) <= 90 and abs(east) <= 180 for *_, north, east in found)
    assert all(is_latin(line.split("|")[0]) for line, *_ in found)
    assert all(is_tamil(t) for line in DATA["names"] for t in line.split("|")[1:2] if t)
    assert all(is_tamil(line.split("|")[2]) for line in DATA["areas"] if not line.endswith("|"))
    spots = Counter((line.split("|")[0], north, east) for line, _, _, north, east in found)
    assert max(spots.values()) == 1


@pytest.mark.parametrize(
    ("name", "north", "east"),
    [
        # Rounded values from general knowledge, so only good to a few kilometres.
        ("Chennai", 13.08, 80.27),
        ("Madurai", 9.93, 78.12),
        ("Coimbatore", 11.0, 76.96),
        ("London", 51.51, -0.13),
        ("Singapore", 1.29, 103.85),
        ("Sydney", -33.87, 151.21),
        ("New York City", 40.71, -74.01),
    ],
)
def test_data_004_known_towns_are_where_they_should_be(
    name: str, north: float, east: float
) -> None:
    """DATA-004 the largest place of that name lies within 0.05 degrees of the known spot."""
    found = [
        (DIGITS.index(size), at)
        for (line, _, _, *at), size in zip(unpack(DATA), DATA["size"], strict=True)
        if line.split("|")[0] == name
    ]
    assert math.dist(max(found)[1], (north, east)) < 0.05
