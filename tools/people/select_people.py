"""Decides who is in the collection, from the stored Wikidata answers.

Everyone must have a name in both languages, one exact and undisputed date of birth, and an
occupation from occupations.txt. That list is also what keeps out people known only as a victim, a
criminal or somebody's child, because none of those is an occupation in it.
"""

import json
import re
from collections import Counter, defaultdict
from collections.abc import Iterable, Mapping, Sequence
from dataclasses import dataclass
from datetime import date
from pathlib import Path

from birth_span import INDIA, Birth
from collect_people import edition_counts
from wikidata import Row, item, items

HERE = Path(__file__).parent
REMOVED = HERE.parents[1] / "data" / "people" / "removed.json"

# Fewest Wikipedia language editions. Chosen by reading names around each number: Goundamani and
# Kannadasan have 8 to 11, while Indians outside Tamil cinema and politics are household names
# from about 15, and people from elsewhere from about 70.
TAMIL_EDITIONS = 8
INDIAN_EDITIONS = 15
WORLD_EDITIONS = 70

# The positions reach back to 1550. The calendar may add 10 days and a zone may take one.
FIRST_BIRTH = date(1550, 3, 1)
ADULT_YEARS = 18

EN_SITE = "https://en.wikipedia.org/"
TA_SITE = "https://ta.wikipedia.org/"
TAMILS = "Q173491"
TAMIL_LANGUAGE = "Q5885"
INDIAN_CITIZENSHIPS = items("Q668 Q129286 Q1775277")
TO_THE_DAY = "11"
JULIAN = "Q1985786"
MORE_THAN_A_REGION = 100_000 * 1_000_000  # square metres
SAME_REGION_DEGREES = 5.0

# Nazi Party and SS.
NOT_A_FEATURE = {"P102": items("Q7320"), "P463": items("Q44687")}
# War crime, crimes against humanity, genocide, rape, terrorism.
GRAVE_CRIMES = items("Q135010 Q173462 Q41397 Q47092 Q7283")
# A court of the time called some freedom fighters and revolutionaries murderers.
MURDER = "Q132821"
FOUGHT_FOR_FREEDOM = items("Q30242234 Q3242115")
# Criminal, serial killer, terrorist, gangster, Holocaust perpetrator, war criminal, jihadist,
# serial rapist, dictator; then pornography, because the widget stands beside children's charts too.
UNSUITABLE_WORK = items(
    "Q2159907 Q484188 Q12414919 Q46961 Q134499738 Q11075015 Q21512362 Q26267537 Q183318 "
    "Q488111 Q17456089 Q17456111 Q1027930"
)


@dataclass(frozen=True)
class Occupation:
    en: str
    ta: str
    items: frozenset[str]
    says: re.Pattern[str]


@dataclass(frozen=True)
class Person:
    id: str
    ta: str
    en: str
    birth: Birth
    group: str  # t, i or w: tied to Tamil, Indian, or from anywhere else.
    editions: int
    works: tuple[int, ...]  # Positions in the occupation list, the most fitting one first.


@dataclass(frozen=True)
class Selection:
    people: list[Person]
    left_out: Counter[str]


def read_occupations() -> list[Occupation]:
    found = []
    for line in (HERE / "occupations.txt").read_text().splitlines():
        if line.startswith("#"):
            continue
        en, ta, numbers, words = (part.strip() for part in line.split("|"))
        says = "|".join(re.escape(word.strip()) for word in words.split(";"))
        found.append(Occupation(en, ta, items(numbers), re.compile(rf"\b(?:{says})s?\b", re.I)))
    return found


def read_removed() -> frozenset[str]:
    """People who are never in the collection, in this build or any later one (FAME-007)."""
    return frozenset(json.loads(REMOVED.read_text())["removed"])


class Answers:
    """The stored answers, looked up by person."""

    def __init__(self, answers: Mapping[str, list[Row]]) -> None:
        self.editions = edition_counts(answers["editions"])
        self.births = grouped(answers["births"])
        self.birthplaces = grouped(answers["birthplaces"])
        self.names = {item(row["p"]): row for row in answers["names"]}
        self.titles = {(item(row["p"]), row["site"]): row["title"] for row in answers["titles"]}
        self.shared_names = {item(row["p"]): row["name"] for row in answers["shared-names"]}
        self.work = grouped(answers["work"])
        # A date copied from a Wikipedia counts as well as one that cites a publication. Where
        # Wikidata had both for an Indian person, they disagreed for 45 of 300, with no sign that
        # either kind is the better one. Those 45 are disputed and left out.
        self.has_origin = {
            (item(row["p"]), row["time"])
            for kind in ("sources", "imports")
            for row in answers[kind]
        }
        self.areas = {item(row["p"]): float(row["area"]) for row in answers["areas"]}
        self.tamil_places = {item(row["p"]) for row in answers["tamil-places"]}
        self.facts: dict[str, dict[str, set[str]]] = defaultdict(lambda: defaultdict(set))
        for row in answers["facts"]:
            self.facts[item(row["p"])][item(row["fact"])].add(item(row["value"]))


def grouped(rows: Iterable[Row]) -> dict[str, list[Row]]:
    found: dict[str, list[Row]] = defaultdict(list)
    for row in rows:
        found[item(row["p"])].append(row)
    return found


def select(answers: Answers, today: date) -> Selection:
    occupations = read_occupations()
    removed = read_removed()
    people: list[Person] = []
    left_out: Counter[str] = Counter()
    for q in answers.names:
        chosen = consider(q, answers, occupations, today) if q not in removed else "removed"
        if isinstance(chosen, Person):
            people.append(chosen)
        else:
            left_out[chosen] += 1
    return Selection(people, left_out)


def consider(
    q: str, answers: Answers, occupations: Sequence[Occupation], today: date
) -> Person | str:
    """The person, or the reason for leaving them out."""
    group, limit = group_of(q, answers)
    if answers.editions[q] < limit:
        return "not known widely enough"
    en, ta = names_of(q, answers)
    if not en or not ta:
        return "no name in one of the languages"
    if not in_script(ta):
        return "a Tamil name in Latin letters"
    birth = birth_of(q, answers)
    if isinstance(birth, str):
        return birth
    if not grown_up(birth.day, answers.facts[q]["P570"], today):
        return "a child"
    if unsuitable(q, answers):
        return "crime, violence or pornography"
    works = works_of(q, answers, occupations)
    if not works:
        return "no occupation from the list"
    return Person(q, ta, en, birth, group, answers.editions[q], works)


def group_of(q: str, answers: Answers) -> tuple[str, int]:
    """Decides only the order and the limit. It is never shown as a statement about the person."""
    facts = answers.facts[q]
    indian = bool(facts["P27"] & INDIAN_CITIZENSHIPS)
    tied_to_tamil = (
        TAMILS in facts["P172"]
        or TAMIL_LANGUAGE in facts["P103"]
        or (indian and TAMIL_LANGUAGE in facts["P1412"])
        or (
            indian and any(item(r["place"]) in answers.tamil_places for r in answers.birthplaces[q])
        )
    )
    if tied_to_tamil:
        return "t", TAMIL_EDITIONS
    return ("i", INDIAN_EDITIONS) if indian else ("w", WORLD_EDITIONS)


def names_of(q: str, answers: Answers) -> tuple[str | None, str | None]:
    """English and Tamil name: the title of the Wikipedia article or, without one, the label."""
    labels = answers.names[q]
    en = answers.titles.get((q, EN_SITE), labels.get("en", answers.shared_names.get(q)))
    ta = answers.titles.get((q, TA_SITE), labels.get("ta"))
    return en and without_note(en), ta and without_note(ta)


def without_note(title: str) -> str:
    """`Vikram (actor)` becomes `Vikram`."""
    return re.sub(r"\s*\([^)]*\)\s*$", "", title).strip()


def in_script(name: str) -> bool:
    """Tamil names must not mix in another script (L10N-001)."""
    return all("\u0b80" <= c <= "\u0bff" or not c.isalpha() for c in name)


def birth_of(q: str, answers: Answers) -> Birth | str:
    rows = [row for row in answers.births[q] if item(row["rank"]) != "ontology#DeprecatedRank"]
    preferred = [row for row in rows if item(row["rank"]) == "ontology#PreferredRank"]
    if not rows or any(row["precision"] != TO_THE_DAY for row in preferred or rows):
        return "no exact date of birth"
    days = [row for row in rows if row["precision"] == TO_THE_DAY]
    times = {row["time"] for row in days}
    if len(times) > 1:
        return "a disputed date of birth"
    [time] = times
    if (q, time) not in answers.has_origin:
        return "a date of birth of unknown origin"
    if time.startswith("-") or date.fromisoformat(time[:10]) < FIRST_BIRTH:
        return "born before the positions begin"
    day = date.fromisoformat(time[:10])
    if (day.month, day.day) == (1, 1):
        return "1 January, which often stands for an unknown day"
    calendars = {item(row["calendar"]) for row in days}
    longitude, countries = birthplace_of(q, answers)
    return Birth(day, JULIAN in calendars, calendars != {JULIAN}, longitude, countries)


def birthplace_of(q: str, answers: Answers) -> tuple[float | None, frozenset[str]]:
    """Longitude, when the place is exact enough to tell the local time, and the countries."""
    rows = answers.birthplaces[q]
    countries = frozenset(item(row["country"]) for row in rows if "country" in row)
    known = countries or frozenset(answers.facts[q]["P27"])
    points = [
        float(row["point"].removeprefix("Point(").split()[0]) for row in rows if "point" in row
    ]
    exact = len({item(row["place"]) for row in rows if "point" in row}) == len(
        {item(row["place"]) for row in rows}
    )
    # One Indian clock serves the whole country, so an Indian state is exact enough.
    vague = any(
        answers.areas.get(item(row["place"]), 0) > MORE_THAN_A_REGION
        or item(row["place"]) in countries
        for row in rows
        if countries != {INDIA} or item(row["place"]) == INDIA
    )
    if not points or not exact or vague or max(points) - min(points) > SAME_REGION_DEGREES:
        return None, known
    return points[0], known


def grown_up(born: date, died: Iterable[str], today: date) -> bool:
    """Whether the person lived, or has lived, to the age of 18."""
    ends = [date.fromisoformat(time[:10]) for time in died if re.match(r"\d{4}-\d\d-\d\dT", time)]
    end = min([*ends, today])
    return (end.year - born.year) - ((end.month, end.day) < (born.month, born.day)) >= ADULT_YEARS


def unsuitable(q: str, answers: Answers) -> bool:
    facts = answers.facts[q]
    work = {item(row["work"]) for row in answers.work[q]}
    return (
        any(facts[kind] & bad for kind, bad in NOT_A_FEATURE.items())
        or bool(facts["P1399"] & GRAVE_CRIMES)
        or (MURDER in facts["P1399"] and not work & FOUGHT_FOR_FREEDOM)
        or bool(work & UNSUITABLE_WORK)
    )


def works_of(q: str, answers: Answers, occupations: Sequence[Occupation]) -> tuple[int, ...]:
    """One or two occupations: those that the short description names first, if it names any."""
    rows = answers.work[q]
    preferred = [row for row in rows if item(row["rank"]) == "ontology#PreferredRank"]
    stated = {item(row["work"]) for row in preferred or rows}
    held = [n for n, occupation in enumerate(occupations) if occupation.items & stated]
    about = answers.names[q].get("about", "")
    named = [(found.start(), n) for n in held if (found := occupations[n].says.search(about))]
    return tuple(n for _, n in sorted(named)[:2]) or tuple(held[:1])
