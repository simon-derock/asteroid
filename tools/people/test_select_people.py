"""Selection is tested with invented people, whose answers have the shape of the real ones."""

import json
import re
from collections.abc import Callable
from datetime import date
from typing import Any

import pytest
import select_people
from birth_span import Birth
from select_people import (
    REMOVED,
    Answers,
    Person,
    consider,
    grown_up,
    read_occupations,
    read_removed,
    select,
)
from wikidata import Row

TODAY = date(2026, 12, 24)
WIKI = "http://www.wikidata.org/entity/"
RANK = "http://wikiba.se/ontology#"
OCCUPATIONS = read_occupations()

Change = Callable[[dict[str, list[Row]]], object]


def answers(change: Change | None = None) -> Answers:
    """Q1 is an invented Indian poet and actor. `change` edits the answers first."""
    q = f"{WIKI}Q1"
    time = "1950-05-06T00:00:00Z"
    rows: dict[str, list[Row]] = {
        "editions": [{"p": q, "editions": "15"}],
        "births": [
            {
                "p": q,
                "rank": f"{RANK}NormalRank",
                "time": time,
                "precision": "11",
                "calendar": f"{WIKI}Q1985727",
            }
        ],
        "birthplaces": [
            {"p": q, "place": f"{WIKI}Q90", "point": "Point(77.5 12.9)", "country": f"{WIKI}Q668"}
        ],
        "names": [{"p": q, "en": "Label", "ta": "பெயர்", "about": "Indian poet and actor"}],
        "titles": [
            {"p": q, "site": "https://en.wikipedia.org/", "title": "Somebody (poet)"},
            {"p": q, "site": "https://ta.wikipedia.org/", "title": "ஒருவர் (கவிஞர்)"},
        ],
        "shared-names": [],
        "work": [
            {"p": q, "work": f"{WIKI}Q33999", "rank": f"{RANK}NormalRank"},
            {"p": q, "work": f"{WIKI}Q49757", "rank": f"{RANK}NormalRank"},
        ],
        "facts": [fact("P27", "Q668")],
        "sources": [{"p": q, "time": time}],
        "imports": [],
        "areas": [],
        "tamil-places": [],
    }
    if change:
        change(rows)
    return Answers(rows)


def fact(kind: str, value: str) -> Row:
    return {
        "p": f"{WIKI}Q1",
        "fact": f"http://www.wikidata.org/prop/direct/{kind}",
        "value": value if value.startswith("19") else f"{WIKI}{value}",
    }


def considered(change: Change | None = None) -> Person | str:
    return consider("Q1", answers(change), OCCUPATIONS, TODAY)


def person(change: Change | None = None) -> Person:
    found = considered(change)
    assert isinstance(found, Person), found
    return found


def works(found: Person) -> list[str]:
    return [OCCUPATIONS[work].en for work in found.works]


def test_a_person_has_names_from_the_articles_and_work_in_the_order_of_the_description() -> None:
    found = person()
    assert (found.id, found.en, found.ta) == ("Q1", "Somebody", "ஒருவர்")
    assert (found.group, found.editions) == ("i", 15)
    assert works(found) == ["poet", "actor"]
    assert found.birth == Birth(date(1950, 5, 6), False, True, 77.5, frozenset({"Q668"}))


def test_labels_stand_in_for_missing_articles() -> None:
    def no_articles(rows: dict[str, list[Row]]) -> None:
        rows["titles"].clear()
        del rows["names"][0]["en"]
        rows["shared-names"].append({"p": f"{WIKI}Q1", "name": "Shared"})

    assert (person(no_articles).en, person(no_articles).ta) == ("Shared", "பெயர்")


def test_work_that_the_description_leaves_out_is_used_only_when_it_says_nothing() -> None:
    assert works(person(lambda r: r["names"][0].update(about="Indian poet"))) == ["poet"]
    assert works(person(lambda r: r["names"][0].update(about="(born 1950)"))) == ["actor"]

    def preferred(rows: dict[str, list[Row]]) -> None:
        rows["names"][0]["about"] = "(born 1950)"
        rows["work"][1]["rank"] = f"{RANK}PreferredRank"

    assert works(person(preferred)) == ["poet"]


@pytest.mark.parametrize(
    ("change", "reason"),
    [
        (lambda r: r["editions"][0].update(editions="14"), "not known widely enough"),
        (
            lambda r: r["names"][0].pop("ta") and r["titles"].pop(),
            "no name in one of the languages",
        ),
        (lambda r: r["titles"][1].update(title="ஒருவர் II"), "a Tamil name in Latin letters"),
        (lambda r: r["births"].clear(), "no exact date of birth"),
        (lambda r: r["births"][0].update(precision="9"), "no exact date of birth"),
        (
            lambda r: r["births"][0].update(rank=f"{RANK}DeprecatedRank"),
            "no exact date of birth",
        ),
        (
            lambda r: r["births"].append({**r["births"][0], "time": "1950-05-07T00:00:00Z"}),
            "a disputed date of birth",
        ),
        (lambda r: r["sources"].clear(), "a date of birth of unknown origin"),
        (lambda r: r["work"].clear(), "no occupation from the list"),
        # Q48282 is a student: known for something else, or for nothing they did.
        (
            lambda r: r.update(work=[{**r["work"][0], "work": f"{WIKI}Q48282"}]),
            "no occupation from the list",
        ),
        (
            lambda r: r["work"].append({**r["work"][0], "work": f"{WIKI}Q484188"}),
            "crime, violence or pornography",
        ),
        (lambda r: r["facts"].append(fact("P1399", "Q41397")), "crime, violence or pornography"),
        (lambda r: r["facts"].append(fact("P1399", "Q132821")), "crime, violence or pornography"),
        (lambda r: r["facts"].append(fact("P102", "Q7320")), "crime, violence or pornography"),
        (lambda r: r["facts"].append(fact("P570", "1968-05-05T00:00:00Z")), "a child"),
    ],
)
def test_data_004_doubtful_records_are_left_out(change: Change, reason: str) -> None:
    """DATA-004"""
    assert considered(change) == reason


@pytest.mark.parametrize(
    ("time", "reason"),
    [
        ("1950-01-01T00:00:00Z", "1 January, which often stands for an unknown day"),
        ("1550-02-28T00:00:00Z", "born before the positions begin"),
        ("-0043-03-15T00:00:00Z", "born before the positions begin"),
    ],
)
def test_data_004_dates_that_cannot_be_trusted_are_left_out(time: str, reason: str) -> None:
    """DATA-004"""

    def born(rows: dict[str, list[Row]]) -> None:
        rows["births"][0]["time"] = rows["sources"][0]["time"] = time

    assert considered(born) == reason


def test_a_conviction_for_murder_does_not_leave_out_a_freedom_fighter() -> None:
    def change(rows: dict[str, list[Row]]) -> None:
        rows["facts"].append(fact("P1399", "Q132821"))
        rows["work"].append({**rows["work"][0], "work": f"{WIKI}Q30242234"})

    assert person(change).id == "Q1"


@pytest.mark.parametrize(
    ("change", "group"),
    [
        (None, "i"),
        (lambda r: r["facts"].append(fact("P103", "Q5885")), "t"),
        (lambda r: r["facts"].append(fact("P1412", "Q5885")), "t"),
        (lambda r: r["facts"].append(fact("P172", "Q173491")), "t"),
        (lambda r: r["tamil-places"].append({"p": f"{WIKI}Q90"}), "t"),
    ],
)
def test_fame_004_a_tie_to_tamil_puts_a_person_in_the_first_group(
    change: Change | None, group: str
) -> None:
    """FAME-004"""
    assert person(change).group == group


def test_fame_004_people_from_elsewhere_must_be_known_more_widely() -> None:
    """FAME-004"""

    def elsewhere(editions: str) -> Change:
        def change(rows: dict[str, list[Row]]) -> None:
            rows["facts"] = [fact("P27", "Q30"), fact("P1412", "Q5885")]
            rows["editions"][0]["editions"] = editions

        return change

    limit = select_people.WORLD_EDITIONS
    assert considered(elsewhere(str(limit - 1))) == "not known widely enough"
    assert person(elsewhere(str(limit))).group == "w"


@pytest.mark.parametrize(
    ("change", "longitude"),
    [
        (None, 77.5),
        (lambda r: r["birthplaces"].clear(), None),
        (lambda r: r["birthplaces"][0].pop("point"), None),
        # A whole country, or a region larger than 100,000 square kilometres outside India.
        (lambda r: r["birthplaces"][0].update(place=f"{WIKI}Q668"), None),
        (lambda r: r["areas"].append({"p": f"{WIKI}Q90", "area": "3e11"}), 77.5),
        (
            lambda r: (
                r["birthplaces"][0].update(country=f"{WIKI}Q30")
                or r["areas"].append({"p": f"{WIKI}Q90", "area": "1.1e11"})
            ),
            None,
        ),
        # Two places far apart.
        (
            lambda r: r["birthplaces"].append(
                {**r["birthplaces"][0], "place": f"{WIKI}Q91", "point": "Point(83.1 12.9)"}
            ),
            None,
        ),
    ],
)
def test_fame_003_a_vague_birthplace_counts_as_unknown(
    change: Change | None, longitude: float | None
) -> None:
    """FAME-003"""
    assert person(change).birth.longitude == longitude


def test_nobody_is_a_child() -> None:
    eighteen = date(2008, 12, 24)
    assert grown_up(eighteen, [], TODAY)
    assert not grown_up(date(2008, 12, 25), [], TODAY)
    assert grown_up(date(1950, 5, 6), ["1968-05-06T00:00:00Z"], TODAY)
    assert not grown_up(date(1950, 5, 6), ["1968-05-05T00:00:00Z"], TODAY)


def test_fame_007_a_removed_person_stays_out(monkeypatch: pytest.MonkeyPatch) -> None:
    """FAME-007"""
    assert [found.id for found in select(answers(), TODAY).people] == ["Q1"]
    monkeypatch.setattr(select_people, "read_removed", lambda: frozenset({"Q1"}))
    selection = select(answers(), TODAY)
    assert selection.people == []
    assert selection.left_out == {"removed": 1}


def test_fame_007_the_removal_list_holds_numbers_only() -> None:
    """FAME-007"""
    listed: dict[str, Any] = json.loads(REMOVED.read_text())
    assert set(listed) == {"about", "removed"}
    assert all(re.fullmatch(r"Q\d+", number) for number in listed["removed"])
    assert len(read_removed()) == len(listed["removed"])


def test_every_occupation_has_words_in_both_languages_and_its_own_items() -> None:
    items = [item for occupation in OCCUPATIONS for item in occupation.items]
    assert len(items) == len(set(items))
    for occupation in OCCUPATIONS:
        assert re.fullmatch(r"[\u0b80-\u0bff ]+", occupation.ta), occupation
        assert re.fullmatch(r"[A-Za-z' ]+", occupation.en), occupation
        assert occupation.says.search(occupation.en), occupation
