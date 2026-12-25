# Asteroid specification

Version 0.1.0 (draft). Last updated 2026-12-24.

Asteroid finds the date and time when a chosen planetary arrangement occurs, and explains why that time fits. It runs entirely in the browser, on phones and desktops, in Tamil and English.

This file says **what** the product must do. [ENGINEERING.md](ENGINEERING.md) says **how** it is built and checked.

## 0. How to read this file

- Every requirement has a permanent ID, such as `SOLVE-002`. An ID is never reused, even after the requirement is removed.
- `[v1]`, `[v2]` and `[later]` say which release a requirement belongs to.
- Every `[v1]` requirement needs at least one automated test that names its ID. The build fails without it.
- "Measured" means a prototype produced the number. "Target" means it is still to be proven.
- A change in behaviour changes this file in the same pull request.

## 1. Scope

In scope for v1:

- Tamil panchangam, using Thirukkanitham.
- South Indian chart with 16 divisional charts.
- A board where planets are placed by hand, and a search that returns matching times.
- Good times for opening a shop or business.
- A widget that shows what a chart shares with well-known people.

Not in scope, in any release:

- Lifespan or death predictions.
- Prediction or selection of a baby's sex.
- DNA Astrology.
- Any claim that a result is guaranteed.

## 2. Definitions register

Traditions and tools disagree on basic definitions. Each choice is fixed here and has a version. Every result records the versions it used, so an old result can always be reproduced.

| ID | Definition | Value |
|---|---|---|
| `sunrise.v1` | Sunrise and sunset | Centre of the Sun at altitude −50′00″ (34′ refraction + 16′ radius) as seen from the place, so about 8.8″ of solar parallax counts. Sea level, flat horizon |
| `tamilDay.v1` | Tamil day | From one sunrise to the next at the given place. Where the Sun does not rise that day there is no Tamil day, and the app says so |
| `tamilMonth.v1` | First day of a Tamil month | The first Tamil day whose sunset, at the given place, finds the Sun in the new sidereal sign |
| `deltaT.v1` | From the Earth's rotation to Terrestrial Time | TT = UT1 + ΔT, with the tables bundled in Skyfield 1.55: US Naval Observatory values twice a year before 1973, IERS data and predictions to January 2027, then a curve towards the long-term parabola of Stephenson, Morrison and Hohenkerk (2016). Newer data makes a new version |
| `ayanamsa.lahiri.v1` | Ayanamsa | Mean Lahiri: 23.245524743° at JD 2435553.5 TT, moved by IAU 2006 general precession |
| `node.mean.v1` | Rahu | Mean longitude of the Moon's ascending node by the IERS polynomial, in arcseconds with T in Julian centuries TT from J2000.0: 450160.398036 − 6962890.5431 T + 7.4722 T² + 0.007702 T³ − 0.00005939 T⁴. Ketu is exactly opposite |
| `house.wholeSign.v1` | Houses | The Lagnam's sign is house 1; each following sign is the next house |
| `vimshottari.v1` | Order and years of the dasa lords | Ketu 7, Venus 20, Sun 6, Moon 10, Mars 7, Rahu 18, Jupiter 16, Saturn 19, Mercury 17, starting from Ashwini with Ketu |
| `dasaYear.v1` | Vimshottari year | 365.25 days (awaiting astrologer review) |

`sunrise.v1` differs by a few minutes from the "centre of the disc, no refraction" sunrise that some almanacs use. For Chennai on 2026-12-24 the prototype gave 06:27 and 06:31.

## 3. Numbers and units

- **NUM-001 [v1]** Angles that decide a boundary are whole numbers of milliarcseconds (mas), from 0 up to but not including 1,296,000,000.
- **NUM-002 [v1]** Intervals include their start and exclude their end: `[start, end)`. A planet exactly at 30°00′00″ is in the second sign.
- **NUM-003 [v1]** Instants are whole milliseconds of UTC, inside the engine and when saved. A time shown to the minute is what a clock would show then: 06:27:36 is shown as 06:27. In the interface, English times are written with am and pm, and Tamil times with the part of the day.
- **NUM-004 [v1]** Angles, instants, Julian days, signs and houses are separate types. Passing one where another is expected does not compile.

Exact sizes in mas:

| Part | Size | mas |
|---|---|---|
| Sign | 30° | 108,000,000 |
| Nakshatra, yoga | 13°20′ | 48,000,000 |
| Tithi | 12° | 43,200,000 |
| Karana | 6° | 21,600,000 |
| Nakshatra pada, D9 part | 3°20′ | 12,000,000 |
| D10 part | 3° | 10,800,000 |
| D60 part | 0°30′ | 1,800,000 |

For a divisor that does not split a sign into whole mas (such as D7), the part is `floor(masInSign × n / 108,000,000)`. The product stays exact in a JavaScript number.

## 4. Time and place

- **TIME-001 [v1]** Input is a local date, a local time and a place. The app converts them with IANA time zone rules bundled in the app, so every browser gives the same answer.
- **TIME-002 [v1]** A local time that a clock change skipped or repeated is never resolved silently. The user chooses between two instants. For a skipped time they are the same clock reading with the old and with the new offset.
- **TIME-003 [v1]** The supported range is 1900-01-01 to 2099-12-31, as local dates. Planet data extends past both ends so that every local time in the range works.
- **TIME-004 [v1]** UTC is used as UT1 everywhere, so one clock drives the Earth's rotation and, through `deltaT.v1`, the planets. The two differ by at most 0.9 seconds while leap seconds are in use. That moves the Lagnam by about 16″ at most at Chennai's latitude, and the Moon by about 0.5″. If leap seconds end, as planned for 2035, far future times drift by a few seconds more.
- **TIME-005 [v1]** The app shows both days when they differ: the calendar day and the Tamil day.
- **TIME-006 [v1]** A birth close to sunrise shows both possible Tamil days, because clock error or another definition of sunrise can change the answer. Close means within 5 minutes up to 40° of latitude, and within 12 minutes beyond it.
- **TIME-007 [v1]** For dates before 1970, the app notes that time zone records are certain only for each zone's main city.

Example for TIME-005, Chennai:

> 24 December 2026, 05:00. Calendar day: Thursday. Tamil day: **Wednesday**, Margazhi 8, because the Sun has not risen yet.

## 5. Planet positions

- **EPH-001 [v1]** Positions come from data packs built from NASA JPL DE440, with no server and no third-party astrology library.
- **EPH-002 [v1]** Sun, Moon, Mercury, Venus, Mars, Jupiter and Saturn agree with the reference calculation within 0.1″ of longitude over the full supported range, compared at the same Terrestrial Time.
- **EPH-003 [v1]** Positions are geocentric and apparent, including light time and aberration. Light deflection near the Sun is added by formula instead of being stored. Behind the Sun's disc, where the formula has no meaning, the shift shrinks evenly to zero at the centre.
- **EPH-008 [v1]** Mars, Jupiter and Saturn are placed at the centre of mass of the planet and its moons, as in DE440s. The planet itself is within about 0.1″ of that point.
- **EPH-004 [v1]** Sidereal longitude is mean tropical longitude minus mean ayanamsa. Nutation cancels and is not applied twice.
- **EPH-005 [v1]** A date outside a pack's range is an error. The app never extrapolates.
- **EPH-007 [v1]** The mean node comes from a formula and agrees with the reference within 0.2″. Measured: 0.0005″.
- **EPH-006 [v1]** Each pack carries its version, source, range and SHA-256 hash. A mismatch stops loading.

Measured: 826 KiB for 200 years, or 574 KiB compressed. The largest error against 500 independently calculated moments is 0.009″.

## 6. Panchangam

The panchangam is the base layer. The board, the search and the rules all use it.

- **PAN-001 [v1]** The weekday (vaaram) belongs to the whole Tamil day. It is the weekday of the local date in the middle of that day's daylight, so it never depends on the hour of sunrise.
- **PAN-002 [v1]** Tithi is `floor((Moon − Sun) / 12°) + 1`, from 1 to 30.
- **PAN-003 [v1]** Nakshatra is `floor(Moon / 13°20′) + 1`, from 1 to 27, with pada 1 to 4.
- **PAN-004 [v1]** Yoga is `floor((Moon + Sun) / 13°20′) + 1`, from 1 to 27, using sidereal longitudes.
- **PAN-005 [v1]** Karana is the half-tithi, from 1 to 60. Number 1 is Kimstughna, 2 to 57 repeat the seven moving karanas starting with Bava, and 58 to 60 are Shakuni, Chatushpada and Naga.
- **PAN-006 [v1]** Every element shows its start and end time, within 1 second of the exact crossing in the planet data used. One that covers two sunrises belongs to both days. One that covers none is listed in the day in which it falls.
- **PAN-007 [v1]** For a birth, tithi, nakshatra, yoga and karana are those at the moment of birth. Weekday and Tamil date are those of the Tamil day.
- **PAN-008 [v1]** Tamil date and month follow `tamilMonth.v1`. When the Sun enters a sign within 60 seconds of sunset, the app notes that the month could begin a day earlier or later.
- **PAN-011 [v1]** Outside India, when the Tamil date in Chennai differs from the local one, both are shown.
- **PAN-009 [v1]** For years with a published Tamil Nadu holiday list, a holiday that falls on a different day from the Thirukkanitham date is shown beside it. In 2026, Thai 1 is 14 January and the Pongal holiday is 15 January.
- **PAN-010 [v1]** Anything that depends on the day or night lord, such as horai or Maandhi, uses the Tamil day, never the calendar day.

## 7. Chart

- **CHART-001 [v1]** The Lagnam is computed for the exact place and time with true obliquity and apparent sidereal time, then made sidereal by removing nutation and mean ayanamsa. Latitude is the one printed on maps. It agrees with the reference within 1″ between latitudes 60°S and 60°N.
- **CHART-002 [v1]** The chart is drawn in the South Indian style: signs stay fixed and planets move. No other style is offered.
- **CHART-003 [v1]** Each planet shows sign, degree, nakshatra, pada and house.
- **CHART-004 [v1]** The app shows how long each part of the chart stays the same around the given time. Example: "The Lagnam holds from 05:12 to 07:20; the D9 Lagnam holds from 05:58 to 06:11."
- **CHART-005 [v1]** Vimshottari periods are given at four levels: dasa, bukthi, antharam and sookshmam. The app notes that one minute of birth time can move these dates by up to 6 days.
- **CHART-006 [v1]** Beside the charts stands a table of the twelve houses: sign, lord, the house in which the lord stands, the planets in it, the planets that aspect it, and its Sarvashtakavarga points. The points of a chart always add up to 337. The table gives the numbers and does not judge them.

### 7.1 Divisional charts

- **VARGA-001 [v1]** The 16 charts below can be viewed.
- **VARGA-002 [v1]** Only D1, D9 and D10 can be searched.
- **VARGA-003 [v1]** D60 always shows that its Lagnam changes about every 2 minutes.

Signs are numbered 1 to 12 from Mesham. "Odd" and "even" refer to that number. The part number `k` starts at 0. Unless the table names the sign of each part, the result counts forward `k` signs from the start sign. "9th from it" counts the sign itself as the 1st.

| Chart | Start sign |
|---|---|
| D1 | The sign itself |
| D2 | Two parts. Odd: Simmam, then Kadagam. Even: Kadagam, then Simmam |
| D3 | Three parts: the sign itself, then the 5th and the 9th from it |
| D4 | Four parts: the sign itself, then the 4th, 7th and 10th from it |
| D7 | Odd: the sign. Even: 7th from it |
| D9 | Movable: the sign. Fixed: 9th from it. Dual: 5th from it |
| D10 | Odd: the sign. Even: 9th from it |
| D12 | The sign itself |
| D16 | Movable: Mesham. Fixed: Simmam. Dual: Dhanusu |
| D20 | Movable: Mesham. Fixed: Dhanusu. Dual: Simmam |
| D24 | Odd: Simmam. Even: Kadagam |
| D27 | Fire: Mesham. Earth: Kadagam. Air: Thulam. Water: Magaram |
| D30 | Unequal parts, see below |
| D40 | Odd: Mesham. Even: Thulam |
| D45 | Movable: Mesham. Fixed: Simmam. Dual: Dhanusu |
| D60 | The sign itself |

D30, odd signs: 5° Mesham, 5° Kumbam, 8° Dhanusu, 7° Mithunam, 5° Thulam. Even signs: 5° Rishabam, 7° Kanni, 8° Meenam, 5° Magaram, 5° Viruchigam.

These follow the Parashara scheme and await astrologer review with verse numbers.

## 8. Rule language

One language describes yogas, good times, board positions and searches. A yoga is a saved search.

- **RULE-001 [v1]** Rules are data, not code. Adding a rule needs no change to the engine.
- **RULE-002 [v1]** Evaluating a rule returns a trace: each condition, its result, and the values used.
- **RULE-003 [v1]** Every rule names its source text and verse, the variant it follows, its Tamil and English names, a short explanation in both languages, a link to the page, and its effect: `supports`, `weakens` or `neutral`.
- **RULE-004 [v1]** Every rule carries at least one example that matches, one that does not, and one at each boundary.
- **RULE-005 [v1]** A rule is `draft` until a named astrologer approves it. Notes list what the verse says but the rule cannot test, and an approved rule has none left. Draft rules never reach users.
- **RULE-006 [v1]** When sources disagree, each version is its own rule. They are never merged silently.
- **RULE-007 [v1]** The same rule gives the same answer in the chart, on the board and in the search.

```ts
type Condition =
  | { kind: "all" | "any"; of: Condition[] }
  | { kind: "not"; of: Condition }
  | { kind: "atLeast"; count: number; of: Condition[] }
  | { kind: "inSign"; body: Body | "lagnam"; chart: Chart; signs: Sign[] }
  | { kind: "inHouse"; body: Body; from: Reference; houses: House[] }
  | { kind: "together"; bodies: Body[] }
  | { kind: "aspects"; from: Body; to: Body | House; by?: House[] }
  | { kind: "ownsHouse"; body: Body; houses: House[] }
  | { kind: "dignity"; body: Body; oneOf: Dignity[] }
  | { kind: "clearOfSun"; body: Body }
  | { kind: "panchangam"; limb: Limb; oneOf: number[] }
  | { kind: "starCount"; oneOf: number[] } // From the owner's nakshatra to the Moon's, 1 to 27.
  | { kind: "dayPart"; oneOf: number[] } // Eighths of the daylight, 1 to 8. Used inside the engine only.
  | { kind: "tamilDate"; month: number; days: number[] };

// Wherever a condition takes a Body, it may also name a planet by the house it rules.
type Body = Planet | { lordOf: House };
type Reference = "lagnam" | "moon" | "sun" | "birthMoon";
```

Example:

```yaml
id: yoga.gajakesari.a
name: { ta: கஜகேசரி யோகம், en: Gajakesari Yoga }
source: { text: Brihat Parashara Hora Shastra, verse: to be confirmed }
effect: supports
status: draft
when: { kind: inHouse, body: jupiter, from: moon, houses: [1, 4, 7, 10] }
```

## 9. Search

- **SOLVE-001 [v1]** A result is a time window with a start and an end, never a single instant.
- **SOLVE-002 [v1]** Results equal those of a slow, simple search that checks every instant. This is tested on thousands of random boards.
- **SOLVE-003 [v1]** No window is missed, however short. A fast index may only shortlist, and it must include every slot in which a match is possible.
- **SOLVE-004 [v1]** Window edges are within 1 second of the exact crossing in the planet data used.
- **SOLVE-005 [v1]** Conditions that do not depend on place are solved first. The Lagnam and sunrise are computed only in and near the windows that remain: at most 16 days outside one, so that the work can be kept and used again.
- **SOLVE-006 [v1]** When nothing matches, the search names the smallest changes that produce a match, with the number of windows each one gives.
- **SOLVE-007 [v1]** "Must" conditions filter. "Prefer" conditions only order the results.
- **SOLVE-008 [v1]** The same input always gives the same results in the same order.
- **SOLVE-009 [v1]** A search runs off the main thread, shows results as they are found, and can be cancelled.

## 10. Board

- **BOARD-001 [v1]** The user places planets on an empty chart. Any planet may be left out.
- **BOARD-002 [v1]** Picking up a planet marks the squares it can occupy with the current pieces and date range, with the number of matches for each.
- **BOARD-003 [v1]** An unavailable square explains itself. Example: "Mercury is never more than about 28° from the Sun."
- **BOARD-004 [v1]** Rahu and Ketu always move together, opposite each other.
- **BOARD-005 [v1]** Planets that cannot change sign within the chosen date range are shown as locked.
- **BOARD-006 [v1]** D1, D9 and D10 are linked. A planet's sign in D1 leaves 9 possible signs in D9 and 10 in D10; the rest dim.
- **BOARD-007 [v1]** Each planet can be set to must, prefer or free.
- **BOARD-008 [v1]** Everything works by dragging, by tapping a planet and then a square, and by keyboard.
- **BOARD-009 [v1]** On phones one chart fills the screen and a swipe changes between D1, D9 and D10. On desktop all three are side by side.
- **BOARD-010 [v1]** A board can be shared as a link. The link holds the arrangement only, never birth details.

## 11. Good times

- **MUH-001 [v1]** For a shop or business opening, the user gives a place, a date range and the owner's nakshatra. The result is a ranked list of windows.
- **MUH-002 [v1]** Each window explains itself with its rule trace.
- **MUH-003 [v1]** The user can enter several fixed time slots and see them compared.
- **MUH-004 [v2]** For a planned caesarean, the user must first enter the time range set by the doctor. The search never looks outside it and says that the doctor's decision comes first.

## 12. Positive only

Asteroid shows strengths. It does not show negative findings.

- **POS-001 [v1]** The engine evaluates everything, including factors that weaken a result, and uses them to filter and order. Only findings from approved rules that support the result, and really hold, leave the engine.
- **POS-002 [v1]** The interface can only receive the `Highlight` type, which has no field for a negative finding. Code that tries to pass one does not compile.
- **POS-003 [v1]** Positive never means untrue. A yoga that is not formed is never shown as formed.
- **POS-004 [v1]** If a user asks about something their chart does not have, the answer is neutral and short, followed by what it does have.
- **POS-005 [v1]** Practical facts are always shown, in neutral words: birth time accuracy, missing data, and limits set by a doctor.
- **POS-006 [v1]** The About page states that the app shows supportive factors only.
- **POS-007 [v1]** Text shown to users is checked in both languages against a list of negative and guaranteeing words.
- **POS-008 [v1]** Times to avoid are not listed. The app shows the good windows instead.

## 13. Shared with well-known people

- **FAME-001 [v1]** Beside a chart, a small widget names one well-known person and one thing the two charts share. A tap shows the next.
- **FAME-002 [v1]** The rarest shared feature comes first. Rarity is the share of people in the data set who have it, among those for whom it is certain, and the data set is named. The person's recorded birth date is shown.
- **FAME-003 [v1]** When a person's birth time is unknown, only features that stay the same for that whole day are compared. Lagnam and houses are never shown for them.
- **FAME-004 [v1]** People are ordered by how widely known they are, with Tamil and Indian people first for Tamil users.
- **FAME-005 [v1]** The widget states a shared feature. It never says the user will become like that person.
- **FAME-006 [v1]** While planets are placed on the board, people born under that arrangement appear.
- **FAME-007 [v1]** A person can be removed from the data on request, and stays removed in later builds.
- **FAME-008 [v2]** The board shows organisations founded under the same arrangement.

## 14. Asking in words

- **ASK-001 [v1]** A question in Tamil or English becomes one or more boards and a search, which the user sees and can change before it runs. A house without a known Lagnam gives one board for each Lagnam sign.
- **ASK-002 [v1]** The language layer only fills in the board. It never calculates a position, a date or a yoga.
- **ASK-003 [v1]** Version 1 uses a fixed grammar and word lists, with no download and no network.
- **ASK-004 [v1]** Words that are not understood are shown to the user, not guessed.
- **ASK-005 [v2]** An optional language model may run inside the browser after the user agrees to the download.

## 15. Later features

- **BTIME-001 [v2]** Birth time finder: for a range of possible times, show what changes, what stays the same, and at which minute.
- **BOOK-001 [v2]** A complete Tamil or English chart book as a printable PDF with selectable text.
- **KP-001 [v2]** KP sub-lords: 249 divisions, which is 243 plus the 6 split by sign borders.
- **TRAD-001 [v2]** Panchapakshi, Jamakkol, Maandhi and Gulikan, and the ten poruthams, each under the positive-only rules.
- **STR-001 [v2]** Shadbala, the Ashtakavarga of each planet and Jaimini karakas.
- **VAKYA-001 [later]** Vakya panchangam as a second system.

## 16. Languages

- **L10N-001 [v1]** The interface has two modes, Tamil and English. Neither mixes in the other. There are two exceptions: the button that switches the language names the other one in its own script, and a place without a recorded Tamil name keeps its English name. Asteroid never makes up a Tamil spelling.
- **L10N-002 [v1]** A missing translation fails the build.
- **L10N-003 [v1]** Every astrological term has one approved Tamil form and one approved English form, kept in one glossary.

## 17. Privacy and offline use

- **PRIV-001 [v1]** Birth details never leave the device. After the app has loaded, it makes no request to any other host.
- **PRIV-002 [v1]** There is no account, no tracking and no analytics.
- **PRIV-003 [v1]** Once loaded, everything works without a connection.
- **PRIV-004 [v1]** Saved charts stay on the device, and the user can delete all of them in one step.
- **PRIV-005 [v1]** The repository contains no real person's private birth details. Tests use invented charts.

## 18. Data sources and licences

The project's own code and rule texts are under the [Apache License 2.0](LICENSE).

| Source | Use | Licence |
|---|---|---|
| NASA JPL DE440 | Planet positions | [Free to use](https://naif.jpl.nasa.gov/naif/rules.html), no fee |
| US Naval Observatory and IERS | Rotation of the Earth, ΔT | Public domain, [approved for public release](https://maia.usno.navy.mil/) |
| IANA time zone database | Local time | Public domain |
| GeoNames | Places | CC BY 4.0, credit shown in the app |
| Wikidata | Well-known people, Tamil names of places in India | CC0 |
| Noto Serif, Noto Serif Tamil | Font | SIL Open Font License 1.1 |
| Open Gauquelin Database | People with birth times `[v2]` | CC BY-SA 4.0, kept as a separate file |

- **DATA-001 [v1]** A source enters the project only with a recorded licence, origin, version and hash.
- **DATA-002 [v1]** Code under AGPL or GPL, data under non-commercial terms, and data of unknown origin are not used.
- **DATA-003 [v1]** Rule texts are written in our own words and cite the verse. Modern translations are not copied.
- **DATA-004 [v1]** Imported data is checked before use. Known problem: 103 of 962 Paris records in the Open Gauquelin export have the wrong sign on their longitude.

## 19. Budgets

A change that breaks a budget fails the build.

| ID | Budget | Target | Measured so far |
|---|---|---|---|
| **BUD-001** | Planet longitude error | ≤ 0.1″ | 0.009″ against independent values |
| **BUD-002** | Window edge error | ≤ 1 s | Not yet measured |
| **BUD-003** | Legal squares after picking up a piece, mid-range phone | ≤ 16 ms | 4.5 ms at most on a laptop, for D1, D9 and D10 over 200 years |
| **BUD-004** | Three-planet search over 200 years, mid-range phone | ≤ 100 ms | 0.8 ms prepared and 72 ms unprepared, on a laptop |
| **BUD-005** | Planet data for 200 years | ≤ 1 MiB | 826 KiB, 574 KiB compressed |
| **BUD-006** | First load, compressed, without the optional model | ≤ 3 MiB | Not yet measured |
| **BUD-007** | Requests to other hosts after loading | 0 | Not yet measured |

## 20. Reference values

Chennai is 13.0827°N, 80.2707°E, UTC+05:30. Tolerance is 1 second unless stated.

| Case | Expected | Evidence |
|---|---|---|
| Sunrise, 2026-12-24 | 06:27:36 | Skyfield with DE440 |
| Pournami ends, 2026-12-24 | 06:58:14 | Two independent calculations |
| Thiruvathirai ends, 2026-12-25 | 01:47:17 | Prototype; a published almanac prints 01:47 |
| Yoga and karana at sunrise, 2026-12-24 | Shukla, Bava | Prototype and a published almanac |
| Tamil date, 2026-12-24 at 12:00 | Margazhi 9, Thursday | Prototype and a published almanac |
| Tamil date, 2026-12-24 at 05:00 | Margazhi 8, Wednesday | Follows from `tamilDay.v1` |
| Sun enters Magaram, 2026-01-14 | 15:07:17 | Skyfield with DE440 and `ayanamsa.lahiri.v1` |
| Thai 1 in 2026 | 14 January | Prototype and a published almanac |
| Thai 1 in 2027 | 15 January | The Sun enters at 21:10:22 on the 14th, after sunset |
| Mean Lahiri ayanamsa, 2000-01-01 12:00 TT | 23.857056° ± 0.2″ | Own formula; another library differs by a constant 0.13″ |

Every astronomical time in this table has two independent calculations. The full set of reference values is in [tests/golden](tests/golden/README.md).

## 21. Open questions

| ID | Question | Needed by |
|---|---|---|
| OPEN-1 | Which astrologer reviews and approves the rules? | First public rule |
| OPEN-2 | Length of the dasa year: 365.25, 365.2425 or 360 days | CHART-005 |
| OPEN-3 | Which phone model is the reference for the speed budgets? | Board work |
| OPEN-4 | Exact opening-day rules and their source texts | MUH-001 |
| OPEN-6 | Terms for reusing the government holiday list | PAN-009 |
| OPEN-7 | Primary source for the last 0.66″ of `ayanamsa.lahiri.v1`, worth 16 seconds on a Sun entry | A later version of the ayanamsa |
