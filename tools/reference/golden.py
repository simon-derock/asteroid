"""Builds every file in tests/golden/. Each is described in tests/golden/README.md."""

import json
import platform
from collections.abc import Callable
from datetime import date, timedelta
from functools import partial
from importlib.metadata import version
from pathlib import Path
from random import Random
from typing import Any

import numpy as np
from skyfield.searchlib import find_discrete

from reference import dasa, varga
from reference.clock import MS_PER_DAY, Time, delta_t_ms, epoch_ms, time_at, utc_ms_of
from reference.horizon import lagnam, solar_day, sun_altitude
from reference.panchangam import changes, india_midnight, tamil_calendar
from reference.sky import (
    BODIES,
    KERNEL_NAME,
    MAS_PER_DEGREE,
    Sky,
    kernel_sha256,
    mas,
    mean_node,
    orientation,
)

type Document = dict[str, Any]

FOLDER = Path(__file__).resolve().parents[2] / "tests" / "golden"
SEED = 20261224
CHENNAI = (13.0827, 80.2707)
FIRST_MS = epoch_ms(1900)
LAST_MS = epoch_ms(2100)

_PLANETS = ("mars", "mercury", "jupiter", "venus", "saturn")
_HOUR = 3_600_000
# Wider than the Sun ever looks. Closer than this, a planet at the far side is behind the disc.
_SUN_EDGE_MAS = 980_000
# Stricter than the 1 s of SPEC.md. Forgetting the Sun's parallax costs only 0.65 s in Chennai.
_HORIZON_MS = 300

_AT = "UTC (used as UT1) milliseconds since 1970-01-01"
_DELTA_T = "milliseconds of TT minus UT1"
_MAS = "milliarcseconds"
_DEGREES = "degrees, north and east positive"


def _random(name: str) -> Random:
    """Every file has its own numbers, so changing one file never changes another."""
    return Random(f"{SEED} {name}")


def _instant(rng: Random) -> int:
    return FIRST_MS + int(rng.random() * (LAST_MS - FIRST_MS))


def _between(rng: Random, low: float, high: float) -> float:
    return round(low + rng.random() * (high - low), 4)


def _header(
    describes: str,
    definitions: list[str],
    units: dict[str, str],
    tolerance: dict[str, int],
    *,
    seeded: bool = True,
    sky: bool = True,
) -> Document:
    versions = {"python": platform.python_version()}
    if sky:
        versions |= {"skyfield": version("skyfield"), "numpy": version("numpy")}
    return {
        "describes": describes,
        "generator": "tools/reference",
        "versions": versions,
        "kernel": {"name": KERNEL_NAME, "sha256": kernel_sha256()} if sky else None,
        "seed": SEED if seeded else None,
        "definitions": definitions,
        "units": units,
        "tolerance": tolerance,
    }


def _random_instants() -> list[int]:
    rng = _random("positions")
    return [_instant(rng) for _ in range(500)]


def positions(sky: Sky) -> Document:
    columns = ["at", "deltaT", *BODIES, "rahu"]
    rows = []
    for at in _random_instants():
        time = time_at(at)
        longitudes = [mas(sky.sidereal(body, time)) for body in BODIES]
        rows.append([at, delta_t_ms(time), *longitudes, mas(mean_node(time))])
    return {
        **_header(
            "Sidereal longitudes at 500 random instants from 1900 to 2099",
            ["deltaT.v1", "ayanamsa.lahiri.v1", "node.mean.v1"],
            {"at": _AT, "deltaT": _DELTA_T} | dict.fromkeys(columns[2:], _MAS),
            dict.fromkeys(BODIES, 100) | {"rahu": 200},
        ),
        "columns": columns,
        "rows": rows,
    }


class _Sign:
    """True while a function of time is positive, in the form Skyfield's search asks for."""

    step_days = 4.0

    def __init__(self, value: Callable[[Time], Any]) -> None:
        self.value = value

    def __call__(self, time: Time) -> Any:
        return self.value(time) > 0


def _next(sign: _Sign, after: int, days: int) -> list[int]:
    end = min(after + days * MS_PER_DAY, LAST_MS - 1)
    times, _ = find_discrete(time_at(after), time_at(end), sign, epsilon=1.0 / 86_400)
    return [round(at) for at in np.atleast_1d(utc_ms_of(times))] if len(times.tt) else []


def _ahead(sky: Sky, body: str, time: Time) -> Any:
    """Degrees by which a body is ahead of the Sun, from -180 to 180."""
    return (sky.sidereal(body, time) - sky.sidereal("sun", time) + 180.0) % 360.0 - 180.0


def _speed(sky: Sky, body: str) -> Callable[[Time], Any]:
    def speed(time: Time) -> Any:
        later, earlier = time + 1 / 24, time - 1 / 24
        return (sky.sidereal(body, later) - sky.sidereal(body, earlier) + 180.0) % 360.0 - 180.0

    return speed


def stations(sky: Sky) -> Document:
    rng = _random("stations")
    rows = []
    for body in _PLANETS:
        speed = _speed(sky, body)
        found: list[int] = []
        while len(found) < 8:
            # Mars, the slowest to repeat, turns twice in 780 days.
            found += _next(_Sign(speed), _instant(rng), 800)[:1]
        for at in sorted(found):
            time = time_at(at)
            rows.append([at, delta_t_ms(time), body, mas(sky.sidereal(body, time))])
    return {
        **_header(
            "Sidereal longitudes at moments when a planet stands still before turning",
            ["deltaT.v1", "ayanamsa.lahiri.v1"],
            {"at": _AT, "deltaT": _DELTA_T, "longitude": _MAS},
            {"longitude": 100},
        ),
        "columns": ["at", "deltaT", "body", "longitude"],
        "rows": rows,
    }


def _near_sun_row(sky: Sky, body: str, at: int) -> list[Any]:
    time = time_at(at)
    seen = sky.apparent(body, time)
    separation = round(
        float(seen.separation_from(sky.apparent("sun", time)).degrees) * MAS_PER_DEGREE
    )
    farther = float(seen.distance().au) > float(sky.apparent("sun", time).distance().au)
    bent = mas(sky.sidereal(body, time))
    straight = mas(sky.sidereal(body, time, sun_bends_light=False))
    hidden = farther and separation < _SUN_EDGE_MAS
    return [at, delta_t_ms(time), body, bent, straight, separation, hidden]


def near_sun(sky: Sky) -> Document:
    rng = _random("near-sun")
    rows = []
    for body in (*_PLANETS, "moon"):
        wanted, hidden, plain = 8, 0, 0
        instants: list[int] = []
        while plain < wanted or (hidden < 2 and body != "moon"):
            meetings = _next(_Sign(partial(_ahead, sky, body)), _instant(rng), 800)
            meetings = [at for at in meetings if abs(float(_ahead(sky, body, time_at(at)))) < 1]
            if not meetings:
                continue
            at = meetings[0]
            if _near_sun_row(sky, body, at)[-1]:
                if hidden < 2:
                    # The planet passes behind the Sun. Add the hours just before and after, when
                    # it is visible close to the edge and light bends most.
                    hidden += 1
                    instants += [at, *_edges(sky, body, at)]
            elif plain < wanted:
                # At the meeting itself the shift is all in latitude, so step aside a little.
                plain += 1
                instants.append(at + int((rng.random() * 4 - 2) * MS_PER_DAY))
        rows += [_near_sun_row(sky, body, at) for at in sorted(instants)]
    return {
        **_header(
            "Sidereal longitudes close to the Sun, with and without the Sun bending the light",
            ["deltaT.v1", "ayanamsa.lahiri.v1"],
            {
                "at": _AT,
                "deltaT": _DELTA_T,
                "longitude": _MAS,
                "withoutSunDeflection": _MAS,
                "separation": f"{_MAS} between the centres of the body and the Sun",
                "behindSun": "true when the Sun's disc hides the body",
            },
            {"longitude": 100, "withoutSunDeflection": 100},
        ),
        "columns": [
            "at",
            "deltaT",
            "body",
            "longitude",
            "withoutSunDeflection",
            "separation",
            "behindSun",
        ],
        "rows": rows,
    }


def _edges(sky: Sky, body: str, middle: int) -> list[int]:
    """The first half hours before and after `middle` when the body clears the Sun's disc."""
    found = []
    for step in (-_HOUR // 2, _HOUR // 2):
        at = middle
        while _near_sun_row(sky, body, at)[-1]:
            at += step
        found.append(at)
    return found


def earth(sky: Sky) -> Document:
    del sky
    columns = [
        "at",
        "deltaT",
        "ayanamsa",
        "trueObliquity",
        "nutationInLongitude",
        "greenwichSiderealTime",
    ]
    rows = []
    for at in _random_instants()[:100]:
        time = time_at(at)
        turned = orientation(time)
        rows.append(
            [
                at,
                delta_t_ms(time),
                mas(turned.ayanamsa),
                mas(turned.true_obliquity),
                round(turned.nutation_in_longitude * MAS_PER_DEGREE),
                mas(turned.greenwich_sidereal_time),
            ]
        )
    return {
        **_header(
            "How the Earth is turned at the first 100 instants of positions.json",
            ["deltaT.v1", "ayanamsa.lahiri.v1"],
            {"at": _AT, "deltaT": _DELTA_T} | dict.fromkeys(columns[2:], _MAS),
            {
                "ayanamsa": 2,
                "trueObliquity": 50,
                "nutationInLongitude": 50,
                "greenwichSiderealTime": 50,
            },
        ),
        "columns": columns,
        "rows": rows,
    }


def sunrise_chennai(sky: Sky) -> Document:
    rows = []
    for day in (date(2026, 1, 1) + timedelta(days=i) for i in range(365)):
        sunrise, sunset = solar_day(sky, *CHENNAI, india_midnight(day))
        rows.append([day.isoformat(), sunrise, sunset, delta_t_ms(time_at(sunrise or 0))])
    return {
        **_header(
            "Sunrise and sunset in Chennai on every day of 2026",
            ["sunrise.v1", "deltaT.v1"],
            {
                "date": "calendar date in UTC+05:30",
                "sunrise": _AT,
                "sunset": _AT,
                "deltaT": _DELTA_T,
                "place": _DEGREES,
            },
            {"sunrise": _HORIZON_MS, "sunset": _HORIZON_MS},
            seeded=False,
        ),
        "place": {"latitude": CHENNAI[0], "longitude": CHENNAI[1]},
        "columns": ["date", "sunrise", "sunset", "deltaT"],
        "rows": rows,
    }


# Places well inside the polar circles, on dates far from the change between the two states.
_POLAR = (
    (69.6492, 18.9553, date(2026, 6, 21)),
    (69.6492, 18.9553, date(2026, 12, 21)),
    (71.2906, -156.7886, date(2000, 6, 1)),
    (71.2906, -156.7886, date(2000, 12, 25)),
    (78.2232, 15.6267, date(1950, 8, 1)),
    (78.2232, 15.6267, date(2050, 2, 1)),
    (-77.8419, 166.6863, date(1970, 12, 21)),
    (-77.8419, 166.6863, date(2070, 6, 21)),
)


def _local_mean_midnight(day: date, longitude: float) -> int:
    return epoch_ms(day.year, day.month, day.day) - round(longitude / 360 * MS_PER_DAY)


def sunrise_places(sky: Sky) -> Document:
    rng = _random("sunrise-places")
    days = (date(2100, 1, 1) - date(1900, 1, 1)).days
    rows = []
    for _ in range(200):
        latitude, longitude = _between(rng, -60, 60), _between(rng, -180, 180)
        day = date(1900, 1, 1) + timedelta(days=int(rng.random() * days))
        midnight = _local_mean_midnight(day, longitude)
        sunrise, sunset = solar_day(sky, latitude, longitude, midnight)
        rows.append([midnight, latitude, longitude, sunrise, sunset, delta_t_ms(time_at(midnight))])
    polar = []
    for latitude, longitude, day in _POLAR:
        midnight = _local_mean_midnight(day, longitude)
        assert solar_day(sky, latitude, longitude, midnight) == (None, None)
        noon = time_at(midnight + MS_PER_DAY // 2)
        up = bool(sun_altitude(sky, latitude, longitude, noon) > 0)
        polar.append([midnight, latitude, longitude, "alwaysUp" if up else "alwaysDown"])
    return {
        **_header(
            "Sunrise and sunset on 200 random dates and places, and polar days without either",
            ["sunrise.v1", "deltaT.v1"],
            {
                "midnight": f"{_AT}, at 00:00 local mean time",
                "latitude": _DEGREES,
                "longitude": _DEGREES,
                "sunrise": f"{_AT}: the first sunrise after midnight",
                "sunset": f"{_AT}: the first sunset after that sunrise",
                "deltaT": _DELTA_T,
                "sun": "alwaysUp or alwaysDown for 24 hours from midnight",
            },
            {"sunrise": _HORIZON_MS, "sunset": _HORIZON_MS},
        ),
        "columns": ["midnight", "latitude", "longitude", "sunrise", "sunset", "deltaT"],
        "rows": rows,
        "polarColumns": ["midnight", "latitude", "longitude", "sun"],
        "polarRows": polar,
    }


def limbs(sky: Sky) -> Document:
    start, end = india_midnight(date(2026, 1, 1)), india_midnight(date(2027, 1, 1))
    names = ("tithi", "nakshatra", "yoga", "karana")
    return {
        **_header(
            "Every change of tithi, nakshatra, yoga and karana in 2026, Indian time",
            ["deltaT.v1", "ayanamsa.lahiri.v1"],
            {"at": _AT, "part": "number of the part that begins, from 1", "deltaT": _DELTA_T},
            {"at": 1000},
            seeded=False,
        ),
        "range": {"start": start, "end": end},
        "columns": ["at", "part", "deltaT"],
        **{name: _change_rows(sky, name, start, end) for name in names},
    }


def _change_rows(sky: Sky, name: str, start: int, end: int) -> list[list[int]]:
    return [[at, part, delta_t_ms(time_at(at))] for at, part in changes(sky, name, start, end)]


def tamil_dates(sky: Sky) -> Document:
    first, last = date(2026, 1, 1), date(2027, 12, 31)
    start, end = india_midnight(first), india_midnight(last) + MS_PER_DAY
    return {
        **_header(
            "Tamil dates in Chennai for 2026 and 2027, and when the Sun enters each sign",
            ["tamilDay.v1", "tamilMonth.v1", "sunrise.v1", "deltaT.v1", "ayanamsa.lahiri.v1"],
            {
                "date": "calendar date in UTC+05:30 on which the Tamil day begins at sunrise",
                "weekday": "day of the week, also of the Tamil day",
                "month": "1 is Chithirai and 12 is Panguni",
                "day": "day of the Tamil month, from 1",
                "sunrise": _AT,
                "sunset": _AT,
                "at": _AT,
                "sign": "sign the Sun enters, 1 is Mesham",
                "deltaT": _DELTA_T,
                "place": _DEGREES,
            },
            {
                "month": 0,
                "day": 0,
                "sunrise": _HORIZON_MS,
                "sunset": _HORIZON_MS,
                "at": 1000,
            },
            seeded=False,
        ),
        "place": {"latitude": CHENNAI[0], "longitude": CHENNAI[1]},
        "sunEntryColumns": ["at", "sign", "deltaT"],
        "sunEntries": _change_rows(sky, "sunSign", start, end),
        "columns": ["date", "weekday", "month", "day", "sunrise", "sunset"],
        "rows": [
            [
                found.calendar.isoformat(),
                found.calendar.strftime("%A"),
                found.month,
                found.day,
                found.sunrise,
                found.sunset,
            ]
            for found in tamil_calendar(sky, *CHENNAI, first, last)
        ],
    }


def _instants_and_places() -> list[tuple[int, float, float]]:
    rng = _random("lagnam")
    return [(_instant(rng), _between(rng, -60, 60), _between(rng, -180, 180)) for _ in range(500)]


def lagnams(sky: Sky) -> Document:
    del sky
    rows = []
    for at, latitude, longitude in _instants_and_places():
        time = time_at(at)
        value = mas(lagnam(latitude, longitude, time))
        rows.append([at, delta_t_ms(time), latitude, longitude, value])
    return {
        **_header(
            "The sidereal Lagnam at 500 random instants and places",
            ["deltaT.v1", "ayanamsa.lahiri.v1"],
            {
                "at": _AT,
                "deltaT": _DELTA_T,
                "latitude": _DEGREES,
                "longitude": _DEGREES,
                "lagnam": _MAS,
            },
            {"lagnam": 1000},
        ),
        "columns": ["at", "deltaT", "latitude", "longitude", "lagnam"],
        "rows": rows,
    }


def houses(sky: Sky) -> Document:
    names = [*BODIES, "rahu", "ketu"]
    rows = []
    for at, latitude, longitude in _instants_and_places()[:100]:
        time = time_at(at)
        node = float(mean_node(time))
        places = [float(sky.sidereal(body, time)) for body in BODIES]
        rising, *signs = [
            _clear_sign(degrees)
            for degrees in (lagnam(latitude, longitude, time), *places, node, (node + 180) % 360)
        ]
        counted = [(sign - rising) % 12 + 1 for sign in signs]
        rows.append([at, delta_t_ms(time), latitude, longitude, rising, *counted])
    return {
        **_header(
            "Whole-sign houses at the first 100 instants and places of lagnam.json",
            ["house.wholeSign.v1", "node.mean.v1", "deltaT.v1", "ayanamsa.lahiri.v1"],
            {
                "at": _AT,
                "deltaT": _DELTA_T,
                "latitude": _DEGREES,
                "longitude": _DEGREES,
                "lagnamSign": "sign, 1 is Mesham",
                "sun to ketu": "house, 1 to 12",
            },
            {"lagnamSign": 0, "house": 0},
        ),
        "columns": ["at", "deltaT", "latitude", "longitude", "lagnamSign", *names],
        "rows": rows,
    }


def _clear_sign(degrees: float) -> int:
    """The sign, for a longitude too far from a border for the allowed error to change it."""
    within = degrees % 30.0
    assert min(within, 30.0 - within) > 1 / 3600, "too close to a sign border to be a fair test"
    return int(degrees // 30.0) + 1


def divisional_charts() -> Document:
    rng = _random("varga")
    names = [f"d{chart}" for chart in varga.CHARTS]
    longitudes = [int(rng.random() * 12 * varga.SIGN_MAS) for _ in range(300)]
    return {
        **_header(
            "Signs in the 16 divisional charts of SPEC.md section 7.1",
            [],
            {
                "longitude": f"{_MAS}, sidereal",
                "start": f"{_MAS}: the first longitude of the part",
                "d1 to d60": "sign, 1 is Mesham",
            },
            {"sign": 0},
            sky=False,
        ),
        "columns": ["longitude", *names],
        "rows": [
            [longitude, *(varga.varga_sign(chart, longitude) for chart in varga.CHARTS)]
            for longitude in longitudes
        ],
        "partColumns": ["start", "sign"],
        "parts": {
            f"d{chart}": [list(part) for part in varga.parts(chart)] for chart in varga.CHARTS
        },
    }


def _period_row(period: dasa.Period) -> list[Any]:
    return [period.name, dasa.first_ms(period.start), dasa.first_ms(period.end)]


def vimshottari() -> Document:
    rng = _random("vimshottari")
    circle, nakshatra = 27 * dasa.NAKSHATRA_MAS, dasa.NAKSHATRA_MAS
    # Four positions on borders, then 16 random ones.
    moons = [0, nakshatra, nakshatra - 1, circle - 1]
    moons += [int(rng.random() * circle) for _ in range(16)]
    cases: list[dict[str, Any]] = []
    for moon in moons:
        birth = epoch_ms(1940) + int(rng.random() * (epoch_ms(2030) - epoch_ms(1940)))
        whole = dasa.cycle(moon, birth)
        dasas = list(whole.parts())
        # An instant, then both sides of a border of each level, then two more instants.
        border = dasa.first_ms(dasa.chain(moon, birth, birth + 30 * dasa.YEAR_MS)[3].start)
        third = dasa.first_ms(dasas[2].start)
        moments = [birth, border - 1, border, third - 1, third]
        moments += [birth + int(rng.random() * 100 * dasa.YEAR_MS) for _ in range(2)]
        cases.append(
            {
                "birth": birth,
                "moon": moon,
                "dasas": [_period_row(period) for period in dasas],
                "running": [
                    {
                        "at": at,
                        "levels": [_period_row(period) for period in dasa.chain(moon, birth, at)],
                    }
                    for at in moments
                ],
            }
        )
    first = next(dasa.cycle(moons[4], cases[4]["birth"]).parts())
    return {
        **_header(
            "Vimshottari periods at four levels for 20 invented Moon positions and birth times",
            ["dasaYear.v1"],
            {
                "birth": _AT,
                "moon": f"{_MAS}, sidereal",
                "at": _AT,
                "start": f"{_AT}: the first whole millisecond of the period",
                "end": f"{_AT}: the first whole millisecond after the period",
            },
            {"start": 1, "end": 1},
            sky=False,
        ),
        "periodColumns": ["lord", "start", "end"],
        "cases": cases,
        "fullDasa": {
            "case": 4,
            "columns": ["bukthi", "antharam", "sookshmam", "start"],
            "rows": [
                [bukthi.name, antharam.name, sookshmam.name, dasa.first_ms(sookshmam.start)]
                for bukthi in first.parts()
                for antharam in bukthi.parts()
                for sookshmam in antharam.parts()
            ],
        },
    }


NEEDS_SKY: dict[str, Callable[[Sky], Document]] = {
    "positions": positions,
    "positions-stations": stations,
    "positions-near-sun": near_sun,
    "orientation": earth,
    "sunrise-chennai-2026": sunrise_chennai,
    "sunrise-places": sunrise_places,
    "limbs-2026": limbs,
    "tamil-dates-2026-2027": tamil_dates,
    "lagnam": lagnams,
    "houses": houses,
}
NEEDS_NO_SKY: dict[str, Callable[[], Document]] = {
    "varga": divisional_charts,
    "vimshottari": vimshottari,
}
NAMES = (*NEEDS_SKY, *NEEDS_NO_SKY)


def build(name: str) -> Document:
    if name in NEEDS_SKY:
        return NEEDS_SKY[name](Sky())
    return NEEDS_NO_SKY[name]()


def matches_file(name: str, document: Document) -> bool:
    """True when the stored rows equal a fresh calculation. Library versions may differ."""
    stored = json.loads((FOLDER / f"{name}.json").read_text("utf-8"))
    fresh = json.loads(json.dumps(document))
    return _same(stored | {"versions": None}, fresh | {"versions": None})


def _same(left: Any, right: Any) -> bool:
    if isinstance(left, dict) and isinstance(right, dict):
        return left.keys() == right.keys() and all(_same(left[key], right[key]) for key in left)
    if isinstance(left, list) and isinstance(right, list):
        return len(left) == len(right) and all(map(_same, left, right))
    if type(left) is int and type(right) is int:
        # The last bit of a sine may differ between machines and tip the rounding.
        return abs(left - right) <= 1
    return bool(left == right)
