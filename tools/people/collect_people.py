"""Fetches everything the people pack needs from Wikidata, in small slices.

Run: .venv/bin/python tools/people/collect_people.py <folder for the raw answers>

It can be stopped and started again: answers that are already in the folder are not asked again.
"""

import sys
from collections.abc import Iterable
from pathlib import Path

from wikidata import Row, Store, batches, item

# Lowest number of linked pages for a person to be listed. Pages also count Wikiquote and others,
# so the number of Wikipedia language editions can only be smaller.
NEAR_PAGES = 8
WORLD_PAGES = 50
# Lowest number of language editions for the details to be fetched. The builder's limits are higher.
NEAR_EDITIONS = 8
TAMIL_ARTICLE_EDITIONS = 15
WORLD_EDITIONS = 45
BATCH = 150
LIGHT_BATCH = 300

# Q668 India, Q129286 British Raj, Q1775277 Dominion of India.
INDIA = "wd:Q668 wd:Q129286 wd:Q1775277"

CANDIDATES = {
    "candidates-india": f"""SELECT DISTINCT ?p WHERE {{
  VALUES ?country {{ {INDIA} }}
  ?p wdt:P27 ?country; wdt:P31 wd:Q5; wikibase:sitelinks ?pages. FILTER(?pages >= {NEAR_PAGES})
}}""",
    "candidates-tamil-article": f"""SELECT DISTINCT ?p WHERE {{
  ?article schema:isPartOf <https://ta.wikipedia.org/>; schema:about ?p.
  ?p wdt:P31 wd:Q5; wikibase:sitelinks ?pages. FILTER(?pages >= {NEAR_PAGES})
}}""",
    "candidates-world": f"""SELECT DISTINCT ?p WHERE {{
  ?p wikibase:sitelinks ?pages. hint:Prior hint:rangeSafe true. FILTER(?pages >= {WORLD_PAGES})
  ?p wdt:P31 wd:Q5.
}}""",
}

# Each question is asked for a batch of people, whose Q-numbers replace PEOPLE. The service is told
# to keep the written order, because its own order runs out of time.
DETAILS = {
    # timeValue is already in the Gregorian calendar, whatever calendar the editor chose. The
    # service never fills in ?sourced, so SOURCES asks for it again.
    "births": """SELECT ?p ?rank ?time ?precision ?calendar ?sourced WHERE {
  hint:Query hint:optimizer "None".
  VALUES ?p { PEOPLE }
  ?p p:P569 ?s. ?s wikibase:rank ?rank; psv:P569 ?v.
  ?v wikibase:timeValue ?time; wikibase:timePrecision ?precision;
     wikibase:timeCalendarModel ?calendar.
  BIND(EXISTS { ?s prov:wasDerivedFrom/(pr:P248|pr:P854) ?any } AS ?sourced)
}""",
    "birthplaces": """SELECT ?p ?place ?point ?country WHERE {
  hint:Query hint:optimizer "None".
  VALUES ?p { PEOPLE }
  ?p wdt:P19 ?place. OPTIONAL { ?place wdt:P625 ?point } OPTIONAL { ?place wdt:P17 ?country }
}""",
    "names": """SELECT ?p ?en ?ta ?about WHERE {
  hint:Query hint:optimizer "None".
  VALUES ?p { PEOPLE }
  OPTIONAL { ?p rdfs:label ?en. FILTER(LANG(?en) = "en") }
  OPTIONAL { ?p rdfs:label ?ta. FILTER(LANG(?ta) = "ta") }
  OPTIONAL { ?p schema:description ?about. FILTER(LANG(?about) = "en") }
}""",
    "work": """SELECT ?p ?work ?rank WHERE {
  hint:Query hint:optimizer "None".
  VALUES ?p { PEOPLE }
  ?p p:P106 ?s. ?s ps:P106 ?work; wikibase:rank ?rank. FILTER(?rank != wikibase:DeprecatedRank)
}""",
    # P27 citizen of, P102 party, P463 member of, P1399 convicted of, P103 first language,
    # P1412 languages used, P172 people, P570 died, P1196 manner of death, P8032 victim of.
    "facts": """SELECT ?p ?fact ?value WHERE {
  hint:Query hint:optimizer "None".
  VALUES ?p { PEOPLE }
  VALUES ?fact { wdt:P27 wdt:P102 wdt:P463 wdt:P1399 wdt:P103 wdt:P1412 wdt:P172 wdt:P570
                 wdt:P1196 wdt:P8032 }
  ?p ?fact ?value.
}""",
}

EDITIONS = """SELECT ?p (COUNT(?article) AS ?editions) (MAX(?isTamil) AS ?tamil) WHERE {
  hint:Query hint:optimizer "None".
  VALUES ?p { PEOPLE }
  ?article schema:about ?p. ?article schema:isPartOf ?site. ?site wikibase:wikiGroup "wikipedia".
  BIND(IF(?site = <https://ta.wikipedia.org/>, 1, 0) AS ?isTamil)
} GROUP BY ?p"""


# Births to the day that cite a publication or a web page, not only another Wikimedia project.
SOURCES = """SELECT DISTINCT ?p ?time WHERE {
  hint:Query hint:optimizer "None".
  VALUES ?p { PEOPLE }
  ?p p:P569 ?s. ?s psv:P569 ?v. ?v wikibase:timePrecision 11; wikibase:timeValue ?time.
  ?s prov:wasDerivedFrom ?ref. { ?ref pr:P248 ?any } UNION { ?ref pr:P854 ?any }
}"""

# Names that are the same in every language are stored once, under "mul", and not under "en".
SHARED_NAMES = """SELECT ?p ?name WHERE {
  hint:Query hint:optimizer "None".
  VALUES ?p { PEOPLE }
  ?p rdfs:label ?name. FILTER(LANG(?name) = "mul")
}"""

WORK_NAMES = """SELECT ?p ?en ?ta WHERE {
  hint:Query hint:optimizer "None".
  VALUES ?p { PEOPLE }
  OPTIONAL { ?p rdfs:label ?en. FILTER(LANG(?en) = "en") }
  OPTIONAL { ?p rdfs:label ?ta. FILTER(LANG(?ta) = "ta") }
}"""

# In square metres. A birthplace as large as a country says little about the local time.
AREAS = """SELECT ?p (MAX(?size) AS ?area) WHERE {
  hint:Query hint:optimizer "None".
  VALUES ?p { PEOPLE }
  ?p p:P2046 ?s. ?s psn:P2046 ?v. ?v wikibase:quantityAmount ?size.
} GROUP BY ?p"""


def by_number(items: Iterable[str]) -> list[str]:
    """Q-numbers in order. An unknown value is not a Q-number and is left out."""
    return sorted({q for q in items if q.startswith("Q")}, key=lambda q: int(q[1:]))


def candidates(store: Store) -> dict[str, set[str]]:
    return {
        name: {item(row["p"]) for row in store.rows(name, query)}
        for name, query in CANDIDATES.items()
    }


def details(store: Store, kind: str, query: str, people: list[str], size: int) -> list[Row]:
    rows: list[Row] = []
    for number, batch in enumerate(batches(people, size)):
        text = query.replace("PEOPLE", " ".join(f"wd:{q}" for q in batch))
        rows += store.rows(f"{kind}-{number:03}", text)
    return rows


def editions(store: Store, people: list[str]) -> dict[str, int]:
    """Number of Wikipedia language editions with an article about each person."""
    rows = details(store, "editions", EDITIONS, people, LIGHT_BATCH)
    return {item(row["p"]): int(row["editions"]) for row in rows}


def shortlist(store: Store) -> list[str]:
    """People whose details are worth fetching."""
    lists = candidates(store)
    count = editions(store, by_number(set().union(*lists.values())))
    limits = {
        "candidates-india": NEAR_EDITIONS,
        "candidates-tamil-article": TAMIL_ARTICLE_EDITIONS,
        "candidates-world": WORLD_EDITIONS,
    }
    return by_number(
        q for name, limit in limits.items() for q in lists[name] if count.get(q, 0) >= limit
    )


def collect(store: Store) -> dict[str, list[Row]]:
    """Every answer for the shortlist, by kind."""
    people = shortlist(store)
    found = {kind: details(store, kind, text, people, BATCH) for kind, text in DETAILS.items()}
    found["sources"] = details(store, "sources", SOURCES, people, LIGHT_BATCH)
    unnamed = by_number(item(row["p"]) for row in found["names"] if "en" not in row)
    found["shared-names"] = details(store, "shared-names", SHARED_NAMES, unnamed, LIGHT_BATCH)
    works = by_number(item(row["work"]) for row in found["work"])
    found["work-names"] = details(store, "work-names", WORK_NAMES, works, LIGHT_BATCH)
    places = by_number(item(row["place"]) for row in found["birthplaces"])
    found["areas"] = details(store, "areas", AREAS, places, LIGHT_BATCH)
    return found


def main() -> None:
    for kind, rows in collect(Store(Path(sys.argv[1]))).items():
        print(kind, len(rows), "rows", flush=True)


if __name__ == "__main__":
    main()
