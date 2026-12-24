"""Builds data/people/people.json and its manifest from the stored answers.

Run:
PYTHONPATH=tools .venv/bin/python tools/people/build_people.py <answers folder> <de440.bsp> <date>

The date is the day on which people are counted as grown up, so the same input always gives the
same pack. people.json has a version, the occupations as [Tamil, English], and one line for each
person, oldest first:

    [Wikidata number, Tamil name, English name, date of birth, group, language editions,
     occupations by position in the list, signs]

group  t: tied to Tamil, i: Indian, w: anywhere else. It only decides the order.
signs  one character for each entry of SLOTS: 0 for not certain, 1 to 9 and a, b, c for the signs
"""

import gzip
import hashlib
import json
import sys
from dataclasses import dataclass
from datetime import date
from pathlib import Path
from typing import Any

import numpy as np
import skyfield
from birth_span import birth_span
from collect_people import collect
from day_features import BODIES, Features, Positions, check, features
from select_people import (
    INDIAN_EDITIONS,
    TAMIL_EDITIONS,
    WORLD_EDITIONS,
    Answers,
    Person,
    Selection,
    read_occupations,
    select,
)
from wikidata import ENDPOINT, LICENCE, Store

VERSION = "1.0.0"
TARGET = Path(__file__).parents[2] / "data" / "people"
# The Moon has no D9 slot: its pada changes several times in every day.
SLOTS = [("D1", body) for body in BODIES] + [("D9", body) for body in BODIES if body != "moon"]
SIGN_CHARACTERS = "0123456789abc"


@dataclass(frozen=True)
class Pack:
    content: bytes
    manifest: dict[str, Any]


def sign_text(found: Features, row: int) -> str:
    columns = {"D1": found.d1, "D9": found.d9}
    return "".join(
        SIGN_CHARACTERS[columns[chart][row, BODIES.index(body)]] for chart, body in SLOTS
    )


def in_order(people: list[Person]) -> list[Person]:
    return sorted(people, key=lambda person: (person.birth.day, int(person.id[1:])))


def build(selection: Selection, positions: Positions, origin: dict[str, Any], today: date) -> Pack:
    people = in_order(selection.people)
    occupations = read_occupations()
    used = sorted({work for person in people for work in person.works})
    spans = [birth_span(person.birth) for person in people]
    found = features(positions, spans)
    checked = check(positions, spans, found)
    rows: list[list[Any]] = [
        [
            int(person.id[1:]),
            person.ta,
            person.en,
            person.birth.day.isoformat(),
            person.group,
            person.editions,
            [used.index(work) for work in person.works],
            sign_text(found, row),
        ]
        for row, person in enumerate(people)
    ]
    works = [[occupations[work].ta, occupations[work].en] for work in used]
    content = written(works, rows)
    known = {
        f"{chart} {body}": round(float(np.mean([row[7][slot] != "0" for row in rows])), 3)
        for slot, (chart, body) in enumerate(SLOTS)
    }
    groups = {
        name: sum(p.group == name[0] for p in people) for name in ("tamil", "indian", "world")
    }
    manifest = {
        "id": "people",
        "version": VERSION,
        "file": "people.json",
        "bytes": len(content),
        "gzipBytes": len(gzip.compress(content, 9, mtime=0)),
        "sha256": hashlib.sha256(content).hexdigest(),
        "date": today.isoformat(),
        "people": {"total": len(people), **groups},
        "fewestLanguageEditions": {
            "tamil": TAMIL_EDITIONS,
            "indian": INDIAN_EDITIONS,
            "world": WORLD_EDITIONS,
        },
        "certain": known,
        "signsCheckedEveryHalfHour": checked,
        "leftOut": dict(selection.left_out.most_common()),
        "definitions": ["ayanamsa.lahiri.v1", "node.mean.v1", "deltaT.v1"],
        "removed": {
            "file": "removed.json",
            "use": "Wikidata numbers that every build leaves out (FAME-007)",
        },
        "sources": [origin["people"], origin["positions"]],
        "builtWith": {"skyfield": skyfield.__version__, "numpy": np.__version__},
    }
    return Pack(content, manifest)


def written(works: list[list[str]], rows: list[list[Any]]) -> bytes:
    """One line for each person, so that a change in the data can be read as a change in lines."""
    lines = ",\n".join(compact(row) for row in rows)
    return (
        f'{{"version":"{VERSION}",\n"works":{compact(works)},\n"people":[\n{lines}\n]}}\n'
    ).encode()


def compact(value: Any) -> str:
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"))


def main() -> None:
    folder, kernel, today = Path(sys.argv[1]), Path(sys.argv[2]), date.fromisoformat(sys.argv[3])
    store = Store(folder)
    selection = select(Answers(collect(store)), today)
    origin = {
        "people": {
            "name": "Wikidata",
            "origin": ENDPOINT,
            "licence": LICENCE,
            "terms": "https://www.wikidata.org/wiki/Wikidata:Licensing",
            "retrieved": store.last_day(),
            "answersSha256": store.digest(),
        },
        "positions": {
            "name": "NASA JPL DE440",
            "origin": f"https://naif.jpl.nasa.gov/pub/naif/generic_kernels/spk/planets/{kernel.name}",
            "sha256": hashlib.sha256(kernel.read_bytes()).hexdigest(),
            "licence": "Free to use, no fee",
            "terms": "https://naif.jpl.nasa.gov/naif/rules.html",
        },
    }
    pack = build(selection, Positions(kernel), origin, today)
    TARGET.mkdir(parents=True, exist_ok=True)
    (TARGET / "people.json").write_bytes(pack.content)
    text = json.dumps(pack.manifest, indent=2, ensure_ascii=False)
    (TARGET / "manifest.json").write_text(text + "\n")
    print(text)


if __name__ == "__main__":
    main()
