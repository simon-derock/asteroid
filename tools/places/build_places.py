"""Builds data/places/places.json and its manifest from downloaded files.

Run: .venv/bin/python tools/places/build_places.py <GeoNames folder> <Wikidata folder>

Places come from GeoNames. Wikidata adds Tamil names for places and areas in India, matched by
the GeoNames ID it records. The query that fetches them stands in SOURCE.json beside its files.

What is included:
- every populated place in Tamil Nadu and Puducherry
- in the rest of India, every place with a known population, and every seat of a district or state
- in Sri Lanka, Malaysia and Singapore, every place GeoNames lists as a town
- elsewhere, towns of 10,000 people or more, and every capital

The file is JSON, one entry per line, in these parts:

areas      "parent|English|Tamil" for each country, state, district and taluk. `parent` is the
           position of the larger area in this list, and is empty for a country.
groups     "area|zone|count|south|west" for places that follow each other in the lists below.
           South and west are the corner of the group, in thousandths of a degree.
names      "English|Tamil|other|other" for each place. Empty parts at the end are left out.
latitude   Steps of 0.001 degree north of the corner, as three digits in base 90. The first
longitude  digits of all places come first, then all second digits, then all third digits.
size       One digit per place: ten times the logarithm of the population. 0 is unknown.

Base 90 uses the characters from "#" to "}" without the backslash.
"""

import gzip
import hashlib
import io
import json
import math
import re
import subprocess
import sys
import unicodedata
import zipfile
from collections import Counter, defaultdict
from collections.abc import Iterable, Iterator
from difflib import SequenceMatcher
from itertools import groupby
from pathlib import Path
from statistics import median
from typing import NamedTuple

ROOT = Path(__file__).parents[2]
TARGET = ROOT / "data" / "places"
ZONES = ROOT / "data" / "zones" / "zones.json"
ZONE_TABLES = [Path("/usr/share/zoneinfo") / name for name in ("zone.tab", "zone1970.tab")]
FILES = (
    "IN.zip",
    "admin1CodesASCII.txt",
    "admin2Codes.txt",
    "alternateNamesV2.zip",
    "cities500.zip",
    "countryInfo.txt",
)
# The answers of Wikidata, in slices, each compressed with zstd.
LABEL_FILES = "india-tamil-labels-*.json.zst"
CREDIT = (
    "Place data from GeoNames (https://www.geonames.org), licensed under CC BY 4.0 "
    "(https://creativecommons.org/licenses/by/4.0/). Selected and shortened for Asteroid."
)

HOME_STATES = {"IN.25", "IN.22"}
# Countries with many Tamil families, where smaller towns are kept too.
TAMIL_ABROAD = {"LK", "MY", "SG"}
# These towns hold 91% of the people in GeoNames' list of towns. From 5,000 people it would be 95%,
# at the price of about 200 KiB more.
WORLD_POPULATION = 10_000
# Seats without a usable population are ordered as if they had this many people.
SEAT_POPULATION = 10_000
SEATS = {"PPLC", "PPLA", "PPLA2"}
# Abandoned, historical and destroyed places, and former capitals.
GONE = {"PPLQ", "PPLH", "PPLW", "PPLCH"}
PUDUCHERRY_DISTRICTS = {"634", "635", "636", "637"}
# GeoNames cuts "Tirunelveli Kattabomman" short here. Its own English name is Tirunelveli.
AREA_NAMES = {"IN.25.628": "Tirunelveli"}
# The seat of Theni district is Allinagaram, a part of it; people look for Theni. They also write
# New York without "City", and a question compares whole names.
PLACE_NAMES = {"1278983": "Theni", "5128581": "New York"}
# What people call these towns every day. Neither source records it, and without it the nearest
# sound wins: தஞ்சை found Danshui in Taiwan. Only for searching; the full name is shown.
EVERYDAY_NAMES = {
    "1254361": "நெல்லை",
    "1254388": "திருச்சி",
    "1254649": "தஞ்சை",
    "1259425": "பாண்டி",
    "1262260": "நாகை",
    "1264527": "மதராஸ்",
    "1268159": "காஞ்சி",
    "5128581": "நியூயார்க்",
}
# "District", "taluk", "mandal" and "village council" at the end of a Tamil name.
AREA_WORDS = re.compile(" (?:மாவட்டம்|வட்டம்|மண்டலம்|ஊராட்சி)$")

TWIN_KM_VILLAGE = 1.0
TWIN_KM_TOWN = 10.0
FAR_FROM_TALUK_KM = 60.0
# Some villages in Kerala carry the code of Puducherry. They lie 40 km from its nearest district.
WRONG_STATE_KM = 15.0
# Wikidata sometimes gives the GeoNames ID of another place with the same name, but its
# coordinates for the right one can also be 45 km off, as for Kulithalai.
LABEL_KM = 50.0
# Some labels belong to another town, such as தர்மபுரி for Fazilka. From 0 to 1; 1 sounds the same.
LABEL_LIKENESS = 0.45
# "Constituency" at the end of a Tamil name. It says nothing about the town.
NOT_A_TOWN = "தொகுதி"
# Zones really in use where the zone tables do not list the country.
ALSO_USED = {"Europe/Belgrade": "XK", "Europe/Moscow": "GE", "Asia/Jerusalem": "PS"}


class Town(NamedTuple):
    id: str
    name: str
    latitude: float
    longitude: float
    kind: str
    # Codes of the areas around the place, from the country down.
    areas: tuple[str, ...]
    population: int
    zone: str


class Area(NamedTuple):
    id: str
    name: str


class AltName(NamedTuple):
    id: int
    language: str
    name: str
    preferred: bool
    colloquial: bool
    historic: bool


Names = dict[str, list[AltName]]
Pack = dict[str, str | list[str]]


# Reading


def rows(folder: Path, archive: str, member: str) -> Iterator[list[str]]:
    """Reads a table line by line, so a large file never has to fit in memory."""
    with zipfile.ZipFile(folder / archive) as packed, packed.open(member) as lines:
        for line in io.TextIOWrapper(lines, "utf-8", newline="\n"):
            yield line.rstrip("\n").split("\t")


def text_rows(path: Path) -> Iterator[list[str]]:
    for line in path.read_text("utf-8").splitlines():
        if line and not line.startswith("#"):
            yield line.split("\t")


def read_areas(folder: Path) -> dict[str, Area]:
    """Countries, states and the districts of Tamil Nadu and Puducherry, by their joined codes."""
    areas = {r[0]: Area(r[16], r[4].strip()) for r in text_rows(folder / "countryInfo.txt")}
    for r in text_rows(folder / "admin1CodesASCII.txt"):
        areas[r[0]] = Area(r[3], r[2] if r[0].startswith("IN.") else r[1])
    for r in text_rows(folder / "admin2Codes.txt"):
        if r[0].rpartition(".")[0] in HOME_STATES:
            areas[r[0]] = Area(r[3], AREA_NAMES.get(r[0], re.sub(r" district$", "", r[2])))
    return areas


def read_india(folder: Path, areas: dict[str, Area], seen: Counter[str]) -> list[Town]:
    """Every place to keep in India. Adds the taluks of Tamil Nadu and Puducherry to `areas`."""
    towns = []
    district_people = {}
    for r in rows(folder, "IN.zip", "IN.txt"):
        state = f"IN.{r[10]}"
        home = state in HOME_STATES
        if r[7] == "ADM2":
            district_people[f"{state}.{r[11]}"] = int(r[14])
        if r[7] == "ADM3" and home:
            taluk = ".".join((state, r[11], r[12]))
            areas[taluk] = Area(r[0], re.sub(r" Taluk$", "", r[2]))
        if r[6] != "P":
            continue
        if not (home or int(r[14]) > 0 or r[7] in SEATS):
            continue
        codes = [r[10], r[11], r[12]] if home else [r[10]]
        name = PLACE_NAMES.get(r[0], r[2])
        towns.append(town(r, name[:1].upper() + name[1:], codes, r[11]))
        seen["read in India"] += 1
    puducherry = [place for place, district in towns if district in PUDUCHERRY_DISTRICTS]
    kept = []
    for place, district in towns:
        if place.areas[1] == "IN.22" and district not in PUDUCHERRY_DISTRICTS:
            if all(distance_km(place, other) > WRONG_STATE_KM for other in puducherry):
                seen["wrong state"] += 1
                continue
        elif place.population == district_people.get(f"{place.areas[1]}.{district}", -1) > 0:
            seen["population of a whole district removed"] += 1
            place = place._replace(population=0)
        kept.append(place)
    return kept


def read_world(folder: Path, seen: Counter[str]) -> list[Town]:
    towns = []
    for r in rows(folder, "cities500.zip", "cities500.txt"):
        large = int(r[14]) >= WORLD_POPULATION or r[7] == "PPLC" or r[8] in TAMIL_ABROAD
        if r[8] != "IN" and large:
            towns.append(town(r, r[1], [r[10]], "")[0])
            seen["read elsewhere"] += 1
    return towns


def town(r: list[str], name: str, codes: list[str], district: str) -> tuple[Town, str]:
    areas = [r[8]]
    for code in codes:
        if code == "":
            break
        areas.append(f"{areas[-1]}.{code}")
    spelled = name if is_latin(name) else r[2]
    place = Town(
        r[0],
        tidy(PLACE_NAMES.get(r[0], spelled)),
        float(r[4]),
        float(r[5]),
        r[7],
        tuple(areas),
        int(r[14]),
        r[17],
    )
    return place, district


def read_names(folder: Path, wanted: set[str]) -> Names:
    """English, Tamil and unlabelled names. The unlabelled ones are mostly other spellings."""
    names: Names = defaultdict(list)
    for r in rows(folder, "alternateNamesV2.zip", "alternateNamesV2.txt"):
        if r[2] in ("ta", "en", "") and r[1] in wanted and r[3]:
            colloquial, historic = r[6] == "1", r[7] == "1" or r[9] != ""
            name = AREA_WORDS.sub("", tidy(r[3]))
            names[r[1]].append(AltName(int(r[0]), r[2], name, r[4] == "1", colloquial, historic))
    return names


def read_labels(
    folder: Path, towns: list[Town], areas: Iterable[Area], first_id: int, seen: Counter[str]
) -> Names:
    """Tamil labels from Wikidata. Both sources have to agree on the name and where it lies."""
    places = {place.id: place for place in towns}
    english = {area.id: area.name for area in areas} | {p.id: p.name for p in towns}
    labels: Names = defaultdict(list)
    known = set()
    for path in sorted(folder.glob(LABEL_FILES)):
        unpacked = subprocess.run(["zstd", "-dc", str(path)], capture_output=True, check=True)
        for row in json.loads(unpacked.stdout)["results"]["bindings"]:
            key = row["geonames"]["value"]
            # What follows a comma or a bracket only tells two articles with one title apart.
            name = AREA_WORDS.sub("", tidy(re.split(r"[,(]", row["ta"]["value"])[0]))
            if (key, name) in known or key not in english:
                continue
            if key in places and not is_near(places[key], row.get("at", {}).get("value", "")):
                seen["Tamil label of a place elsewhere"] += 1
            elif not is_tamil(name) or name.endswith(NOT_A_TOWN):
                seen["Tamil label that is no name"] += 1
            elif likeness(english[key], name) < LABEL_LIKENESS:
                seen["Tamil label of another name"] += 1
            else:
                known.add((key, name))
                labels[key].append(AltName(first_id + len(known), "ta", name, False, False, False))
                seen["Tamil label added"] += 1
    return labels


def is_near(place: Town, point: str) -> bool:
    match = re.fullmatch(r"Point\((\S+) (\S+)\)", point)
    if not match:
        return False
    other = place._replace(longitude=float(match[1]), latitude=float(match[2]))
    return distance_km(place, other) <= LABEL_KM


# Checking


def distance_km(a: Town, b: Town) -> float:
    """Good to a percent over short distances, which is all that is asked here."""
    east = (a.longitude - b.longitude + 180) % 360 - 180
    middle = math.radians((a.latitude + b.latitude) / 2)
    return math.hypot(a.latitude - b.latitude, east * math.cos(middle)) * 111.2


def zone_countries() -> dict[str, set[str]]:
    """The countries in which each zone is used, from the tables that come with the zone data."""
    found: dict[str, set[str]] = defaultdict(set)
    for path in ZONE_TABLES:
        for r in text_rows(path):
            found[r[2]].update(r[0].split(","))
    return found


def check_places(
    towns: list[Town], areas: dict[str, Area], zones: set[str], seen: Counter[str]
) -> list[Town]:
    """Leaves out what cannot be right (DATA-004) and counts it in `seen`."""
    taluks = Counter(code.rpartition(".")[0] for code in areas if code.count(".") == 3)
    # GeoNames puts all of Chennai into one taluk, Tiruvottiyur, which is only a part of it.
    alone = {
        code for code in areas if code.count(".") == 3 and taluks[code.rpartition(".")[0]] == 1
    }
    kept = []
    for place in towns:
        if place.kind in GONE:
            seen["no longer lived in"] += 1
        elif not (abs(place.latitude) <= 90 and abs(place.longitude) <= 180):
            seen["impossible coordinates"] += 1
        elif place.zone not in zones:
            seen["unknown zone"] += 1
        elif re.search(r"https?:|\?", place.name):
            seen["a remark instead of a name"] += 1
        else:
            around = tuple(code for code in place.areas if code in areas and code not in alone)
            seen["without a known state"] += len(around) < 2
            kept.append(place._replace(areas=around))
    return without_strays(kept, seen)


def without_strays(towns: list[Town], seen: Counter[str]) -> list[Town]:
    """A village far from the rest of its taluk has a wrong coordinate or a wrong taluk."""
    taluks: dict[tuple[str, ...], list[Town]] = defaultdict(list)
    for place in towns:
        if len(place.areas) == 4:
            taluks[place.areas].append(place)
    strays = set()
    for places in taluks.values():
        middle = places[0]._replace(
            latitude=median(p.latitude for p in places),
            longitude=median(p.longitude for p in places),
        )
        strays |= {p.id for p in places if distance_km(p, middle) > FAR_FROM_TALUK_KM}
    seen["far from their taluk"] += len(strays)
    return [place for place in towns if place.id not in strays]


def with_right_zones(towns: list[Town], seen: Counter[str]) -> list[Town]:
    """
    A zone that is not used in the country is a mistake, unless the nearest town that rightly uses
    it is closer than any in the same country: Dhekelia is British but keeps the time of Cyprus.
    """
    used_in = zone_countries()
    for zone, country in ALSO_USED.items():
        used_in[zone].add(country)
    right = [place for place in towns if place.areas[0] in used_in[place.zone]]
    fixed = []
    for place in towns:
        if place.areas[0] not in used_in[place.zone]:
            country = place.areas[0]
            near = [
                other for other in right if other.areas[0] == country or other.zone == place.zone
            ]
            zone = min(near, key=lambda other: distance_km(place, other)).zone
            seen["zone of another country replaced"] += zone != place.zone
            place = place._replace(zone=zone)
        fixed.append(place)
    return fixed


def without_twins(towns: list[Town], names: Names, seen: Counter[str]) -> list[Town]:
    """Keeps one of several entries with one name in one district, almost at the same spot."""
    groups: dict[tuple[str, ...], list[Town]] = defaultdict(list)
    for place in towns:
        groups[(*place.areas[:3], letters(place.name))].append(place)

    def worth(place: Town) -> tuple[bool, int, int]:
        has_tamil = any(is_tamil(name.name) for name in names.get(place.id, []))
        return (not has_tamil, -place.population, int(place.id))

    kept = []
    for places in groups.values():
        chosen: list[Town] = []
        for place in sorted(places, key=worth):
            home = len(place.areas) > 2 or place.areas[-1] in HOME_STATES
            limit = TWIN_KM_VILLAGE if home else TWIN_KM_TOWN
            if all(distance_km(place, other) > limit for other in chosen):
                chosen.append(place)
        seen["listed twice"] += len(places) - len(chosen)
        kept += chosen
    return kept


# Names


def tidy(name: str) -> str:
    return " ".join(unicodedata.normalize("NFC", name).replace("|", " ").split())


# Letters without a plain letter inside them. src/places/sound.ts knows the same ones.
LATIN_EXTRA = "ıłŁđĐðÐøØßæÆœŒəƏħ"
# Curly quotes, the letters written like them, and the long dash.
MARKS = "\u2018\u2019\u02bb\u02bc\u2013"


def is_latin(name: str) -> bool:
    plain = unicodedata.normalize("NFD", name)
    return any(c.isascii() and c.isalpha() for c in plain) and all(
        c.isascii() or unicodedata.combining(c) or c in LATIN_EXTRA or c in MARKS for c in plain
    )


def is_tamil(name: str) -> bool:
    return re.fullmatch(r"[\u0b80-\u0bff][\u0b80-\u0bff \-.()&]*", name) is not None


def letters(name: str) -> str:
    """Only the plain letters and digits, to see whether two spellings differ at all."""
    plain = unicodedata.normalize("NFD", name).casefold()
    return "".join(c for c in plain if c.isascii() and c.isalnum())


def is_same(one: str, other: str) -> bool:
    """Whether two English spellings are one name: Thoothukkudi and Thoothukudi."""

    def plain(name: str) -> str:
        text = letters(name).replace("ee", "i").replace("oo", "u").replace("h", "")
        return re.sub(r"(.)\1", r"\1", text)

    return plain(one) == plain(other)


TAMIL_SOUNDS = dict(zip("கஙசஞடணதநபமயரலவழளறனஜஷஸஹஶ", "knsntntnpmyrlvllrnssshs", strict=True)) | dict(
    zip("அஆஇஈஉஊஎஏஐஒஓஔாிீுூெேைொோௌ", "aaiiuueeaooaaiiuueeaooa", strict=True)
)


def consonants(name: str) -> str:
    """The consonants in rough Latin letters, only good enough to compare two spellings."""
    text = name if not is_tamil(name) else "".join(TAMIL_SOUNDS.get(c, "") for c in name)
    text = re.sub(r"c(?=[eihy])|j|z|sh", "s", letters(text))
    text = re.sub(r"[aeiouyh]", "", text).translate(str.maketrans("gdbcfqw", "ktpkpkv"))
    return re.sub(r"(.)\1+", r"\1", text)


def likeness(english: str, tamil: str) -> float:
    """How much two names sound alike, from 0 to 1. G has two sounds: Gingee is செஞ்சி."""
    spellings = {english.casefold(), re.sub(r"g(?=[ei])", "j", english.casefold())}
    sound = consonants(tamil)
    return max(SequenceMatcher(None, consonants(e), sound).ratio() for e in spellings)


def tamil_name(english: str, names: Iterable[AltName]) -> str:
    """
    The Tamil name to show. Preferred names come first. Of several, the one that sounds most like
    the English name is the full form: கோயம்புத்தூர் for Coimbatore, not கோவை.
    """
    found = [n for n in names if n.language == "ta" and is_tamil(n.name)]
    found = [n for n in found if not (n.colloquial or n.historic)]
    found = [n for n in found if n.preferred] or found
    if not found:
        return ""

    def closeness(name: AltName) -> tuple[float, int]:
        return likeness(english, name.name), -name.id

    return max(found, key=closeness).name


def other_names(place: Town, shown: str, names: Iterable[AltName]) -> list[str]:
    """
    Other spellings to search by, such as Madras and Trichy. Outside India only names marked as
    English count, because unlabelled ones there are in many languages, and nicknames such as "The
    Big Apple" do not. A spelling that begins like the main name is found without its help.
    """
    kept = []
    main = letters(place.name)
    have = {main}
    in_india = place.areas[0] == "IN"
    for name in sorted(names):
        if name.language == "ta" and is_tamil(name.name):
            if name.name != shown and name.name not in kept:
                kept.append(name.name)
        elif in_india or (name.language == "en" and not name.colloquial):
            key = letters(name.name)
            known = key in have or main.startswith(key) or key.startswith(main)
            if is_latin(name.name) and not known:
                have.add(key)
                kept.append(name.name)
    return kept


# Writing

DIGITS = "".join(chr(code) for code in range(35, 126) if chr(code) != "\\")
BASE = len(DIGITS)


def in_digits(values: list[int]) -> str:
    """Three digits for each value. All first digits, then all second, then all third."""
    if values and not 0 <= min(values) <= max(values) < BASE**3:
        raise ValueError("a value does not fit into three digits")
    return "".join(DIGITS[value // BASE**power % BASE] for power in (2, 1, 0) for value in values)


def size_digit(place: Town) -> str:
    people = place.population or (SEAT_POPULATION if place.kind in SEATS else 0)
    return DIGITS[round(10 * math.log10(people)) if people > 1 else 0]


def thousandths(degrees: float) -> int:
    return round(degrees * 1000)


def file_order(place: Town) -> tuple[object, ...]:
    return (place.areas, place.zone, letters(place.name), int(place.id))


def share_tamil_names(towns: list[Town], areas: dict[str, Area], names: Names) -> Names:
    """
    A district and the town it is named after have one Tamil name, but GeoNames often records it
    for only one of them. Areas take it from the town. Only in India do towns take it from the
    area, because elsewhere Tamil names of areas often end in words such as "province".
    """
    shared = dict(names)
    for place in sorted(towns, key=lambda p: -p.population):
        namesakes = {areas[c].id for c in place.areas if is_same(areas[c].name, place.name)}
        same = [place.id, *sorted(namesakes)] if place.areas[0] == "IN" else [place.id]
        tamil = {name for key in same for name in shared.get(key, []) if name.language == "ta"}
        for key in {place.id, *namesakes} if tamil else ():
            shared[key] = sorted({*shared.get(key, []), *tamil})
    return shared


def area_lines(
    towns: list[Town], areas: dict[str, Area], names: Names
) -> tuple[list[str], dict[str, int]]:
    """A line for each area in use, larger areas first, and the position of each code."""
    used = sorted({p.areas[: n + 1] for p in towns for n in range(len(p.areas))})
    position = {path[-1]: i for i, path in enumerate(used)}
    lines = []
    for path in used:
        area = areas[path[-1]]
        parent = position[path[-2]] if len(path) > 1 else ""
        lines.append(f"{parent}|{area.name}|{tamil_name(area.name, names.get(area.id, []))}")
    return lines, position


def pack(version: str, towns: list[Town], areas: dict[str, Area], names: Names) -> Pack:
    towns = sorted(towns, key=file_order)
    lines, position = area_lines(towns, areas, names)
    group_lines, name_lines, north, east = [], [], [], []
    for (path, zone), members in groupby(towns, key=lambda p: (p.areas, p.zone)):
        group = list(members)
        south = min(thousandths(p.latitude) for p in group)
        west = min(thousandths(p.longitude) for p in group)
        group_lines.append(f"{position[path[-1]]}|{zone}|{len(group)}|{south}|{west}")
        for place in group:
            north.append(thousandths(place.latitude) - south)
            east.append(thousandths(place.longitude) - west)
            tamil = tamil_name(place.name, names.get(place.id, []))
            others = other_names(place, tamil, names.get(place.id, []))
            name_lines.append("|".join([place.name, tamil, *others]).rstrip("|"))
    return {
        "version": version,
        "areas": lines,
        "groups": group_lines,
        "names": name_lines,
        "latitude": in_digits(north),
        "longitude": in_digits(east),
        "size": "".join(map(size_digit, towns)),
    }


def count_names(towns: list[Town], names: Names) -> dict[str, int]:
    """How many places can be shown in Tamil (L10N-001)."""
    tamil = [p for p in towns if tamil_name(p.name, names.get(p.id, []))]
    return {
        "places": len(towns),
        "withTamilName": len(tamil),
        "homePlaces": sum(at_home(p) for p in towns),
        "homePlacesWithTamilName": sum(at_home(p) for p in tamil),
    }


def at_home(place: Town) -> bool:
    return len(place.areas) > 1 and place.areas[1] in HOME_STATES


def as_json(value: object) -> bytes:
    """One entry per line, so that a new version of the data shows what changed in a diff."""
    text = json.dumps(value, indent=0, separators=(",", ":"), ensure_ascii=False)
    return (text + "\n").encode()


def build(folder: Path, label_folder: Path) -> dict[str, bytes]:
    """The content of each output file. It depends only on the downloaded files and the zones."""
    zone_data = json.loads(ZONES.read_bytes())
    # "Factory" means that no zone was set. It is not a place.
    zones = {*zone_data["zones"], *zone_data["links"]} - {"Factory"}
    seen: Counter[str] = Counter()
    areas = read_areas(folder)
    towns = read_india(folder, areas, seen) + read_world(folder, seen)
    towns = with_right_zones(check_places(towns, areas, zones, seen), seen)
    used = {areas[code] for place in towns for code in place.areas}
    names = read_names(folder, {area.id for area in used} | {p.id for p in towns})
    # Numbered after all others, so that of two equally good names the one in GeoNames wins.
    last_id = max((name.id for some in names.values() for name in some), default=0)
    for key, labels in read_labels(label_folder, towns, used, last_id, seen).items():
        have = {name.name for name in names[key]}
        names[key] += [label for label in labels if label.name not in have]
    towns = without_twins(towns, names, seen)
    names = share_tamil_names(towns, areas, names)
    for number, (key, name) in enumerate(EVERYDAY_NAMES.items(), 1):
        if key in names:
            everyday = AltName(last_id + number, "ta", name, False, True, False)
            names[key] = [*names[key], everyday]

    with zipfile.ZipFile(folder / "IN.zip") as packed:
        version = "{:04}-{:02}-{:02}".format(*packed.getinfo("IN.txt").date_time)
    content = as_json(pack(version, towns, areas, names))
    manifest = {
        "file": "places.json",
        "version": version,
        "origin": "https://download.geonames.org/export/dump/",
        "licence": "CC BY 4.0",
        "licenceUrl": "https://creativecommons.org/licenses/by/4.0/",
        "credit": CREDIT,
        "sources": {name: sha256(folder / name) for name in FILES},
        "tamilNames": {
            "origin": "https://query.wikidata.org/sparql",
            "licence": "CC0 1.0",
            "sources": {p.name: sha256(p) for p in sorted(label_folder.glob(LABEL_FILES))},
        },
        "zoneVersion": zone_data["version"],
        "counts": count_names(towns, names),
        "checks": dict(sorted(seen.items())),
        "bytes": len(content),
        "sha256": hashlib.sha256(content).hexdigest(),
    }
    described = json.dumps(manifest, indent=2, ensure_ascii=False) + "\n"
    return {"places.json": content, "manifest.json": described.encode()}


def sha256(path: Path) -> str:
    with path.open("rb") as file:
        return hashlib.file_digest(file, "sha256").hexdigest()


def main() -> None:
    if len(sys.argv) != 3:
        raise SystemExit("usage: build_places.py <GeoNames folder> <Wikidata folder>")
    TARGET.mkdir(parents=True, exist_ok=True)
    for name, content in build(Path(sys.argv[1]), Path(sys.argv[2])).items():
        (TARGET / name).write_bytes(content)
        packed = len(gzip.compress(content, 9, mtime=0))
        print(f"{name}: {len(content) / 1024:.1f} KiB, {packed / 1024:.1f} KiB with gzip")


if __name__ == "__main__":
    main()
