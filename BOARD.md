# Board

The one shared board. Rules are in [ENGINEERING.md](ENGINEERING.md), section 14. The lead edits the tables. Everyone else only adds lines at the end of the log.

## Streams

| Stream | Owns | Requirements | Status |
|---|---|---|---|
| `time` | `src/units/civil*`, `src/units/zone*`, `data/zones/`, `tools/zones/` | TIME-001 to TIME-004 | On integration |
| `ephemeris` | `src/ephemeris/` except `sky.ts`, `data/ephemeris/`, `tools/ephemeris/` | EPH-001 to EPH-008, BUD-001, BUD-005 | Working |
| `panchangam` | `src/panchangam/` | PAN-001 to PAN-008, PAN-010, TIME-005, TIME-006 | Working |
| `chart` | `src/chart/` | CHART-001, CHART-003 to CHART-005, VARGA-001, VARGA-003 | Working |
| `search` | `src/rules/`, `src/solver/` | RULE-001 to RULE-007, SOLVE-001 to SOLVE-008, BOARD-002 to BOARD-007 logic | Working |
| `referee` | `tools/reference/`, `tests/golden/` | Independent values for every stream above | Working |
| `places` | `src/places/`, `data/places/`, `tools/places/` | TIME-001 input, DATA-001 to DATA-004 for GeoNames | Working |
| `people` | `src/fame/`, `data/people/`, `tools/people/` | FAME-001 to FAME-007 logic, DATA-001 to DATA-004 for Wikidata | Working |
| `wording` | `src/present/` except `contract.ts`, `docs/glossary.md` | POS-001 to POS-008, L10N-001 to L10N-003, CHART-002 names | Working |
| `interface` | `src/app/`, `index.html` | BOARD-001 to BOARD-010, CHART-002, L10N-001 on screen | Working |
| `platform` | `.github/`, `README.md`, `public/`, `tests/e2e/`, build and test configuration, `package.json` scripts, `tools/budgets*`, `tools/licences*` | PRIV-001 to PRIV-005, BUD-003 to BUD-007, SOLVE-009 | Working |
| `rulebook` | `rulebook/`, `docs/sources.md` | RULE-003 to RULE-006 content, MUH-001 rules, as drafts | Working |

Branch: `agent/<stream>`. Worktree: `.worktrees/<stream>`. Raw downloads stay outside the repository.

Still to start: asking in words (`src/ask/`), wiring the engine to the interface, and a full review.

## Fixed interfaces

Only the lead changes these: `src/units/angle.ts`, `src/units/instant.ts`, `src/units/place.ts`, `src/ephemeris/sky.ts`, `src/present/contract.ts`, `tests/support/synthetic-sky.ts`, `tools/check-layers.mjs`, `tools/trace.mjs`, `SPEC.md`, `ENGINEERING.md`.

## Waiting for the owner

- OPEN-1: astrologer who approves rules.
- OPEN-2: length of the dasa year.
- OPEN-6: holiday list terms. PAN-009 waits for this.

## Log

Format: `- date time | stream | START, NOTE, BLOCKED, REQUEST or DONE | text`

- 2026-12-24 01:08 | referee | START | Independent reference values from Skyfield and DE440s
- 2026-12-24 01:08 | chart | START | src/chart: Lagnam, chart, 16 vargas, stays, dasa; developing against the synthetic sky
- 2026-12-24 01:08 | panchangam | START | sunrise.v1, tamilDay.v1, five limbs, tamilMonth.v1, day lord; against syntheticSky
- 2026-12-24 01:08 | search | START | src/rules (condition language, trace, tables) and src/solver (windows, near misses, squares); against syntheticSky
- 2026-12-24 01:08 | ephemeris | START | Building the DE440 data pack, its loader and the Sky implementation
- 2026-12-24 01:09 | time | START | Local time to instant and back, from the installed IANA zone data (TIME-001 to TIME-004)
- 2026-12-24 01:10 | referee | REQUEST | TIME-004 gives no rule for UTC to TT, and the choice moves the Moon more than EPH-002 allows. My reading: UTC is UT1, so TT = UTC + deltaT with deltaT = TT - UT1 as in Skyfield 1.55 builtin (IERS to 2027-01, then Stephenson-Morrison-Hohenkerk 2016): 1900 -1.98 s, 1950 28.93, 2000 63.83, 2026 69.11, 2050 71.44, 2099.99 95.92. Using leap seconds + 32.184 s instead moves the Moon up to 0.5 arcsec now and about 15 arcsec by 2099. Please fix it as deltaT.v1. Every golden row will carry its deltaT, so positions can be compared at the same TT
- 2026-12-24 01:10 | referee | NOTE | SPEC section 20: 23.857056 deg is the ayanamsa at 2000-01-01 12:00 TT (J2000.0). At 00:00 TT the definition gives 23.857037 deg (0.069 arcsec less). IAU 2006 p_A (arcsec, T in Julian centuries TT from J2000) checked against Skyfield precession matrices to 1 microarcsec: 5028.796195 T + 1.1054348 T^2 + 0.00007964 T^3 - 0.000023857 T^4 - 0.0000000383 T^5
- 2026-12-24 01:11 | lead | NOTE | Accepted the referee's reading: deltaT.v1 is now in SPEC.md section 2, TIME-004 and EPH-002 are reworded, and the ayanamsa epoch in section 20 is corrected to 12:00 TT. See integration.
- 2026-12-24 01:13 | panchangam | REQUEST | tools/check-layers.mjs fails any src/**/*.test.ts that imports tests/support/synthetic-sky.ts (src may not import ...), so no stream can commit a colocated test that uses syntheticSky. Proposal: in *.test.ts files only, allow imports from tests/support/. I keep my tests in src/panchangam as ENGINEERING.md shows and will not work around the check; until it changes I commit nothing that needs the synthetic sky
- 2026-12-24 01:13 | panchangam | NOTE | For ephemeris: a Tamil date needs the Sun's last sign change (up to 32 days back) and the Tamil day around it, and a tithi or nakshatra needs up to 28 h on both sides. To answer for all of 1900-01-01 to 2099-12-31 local time, a pack's range should start at least 35 days before and end at least 3 days after
- 2026-12-24 01:13 | panchangam | NOTE | For time: my functions take the local clock as (at: UtcMs) => milliseconds to add to UTC. A zone lookup of that shape plugs in directly
- 2026-12-24 01:15 | search | REQUEST | Same need as panchangam: *.test.ts under src/ must be able to import tests/support/. Until check-layers allows it I commit nothing that needs the synthetic sky
- 2026-12-24 01:16 | time | NOTE | For panchangam: offsetAt(at, zone) returns the milliseconds to add to UTC, so (at) => offsetAt(at, zone) is your clock. Zone data covers 1899-11-01 to 2100-02-01, wider than the range users can enter; outside it offsetAt throws a RangeError. CivilDate itself stays inside 1900-01-01 to 2099-12-31
- 2026-12-24 01:16 | time | NOTE | TIME-003 is silent on whether the range is local or UTC. My reading: it is the local date, because that is what people enter. So a valid local time can be an instant up to 16 h outside 1900-01-01 to 2099-12-31 UTC, and a Sky range must allow for that
- 2026-12-24 01:16 | time | REQUEST | TIME-002 does not say which two instants a skipped time offers. My reading: before is the last millisecond ahead of the change and after is the change itself. The other choice is the same reading with the old and the new offset (02:30 becomes 01:30 or 03:30)
- 2026-12-24 01:17 | ephemeris | NOTE | Sky range will be 1899-11-11 to 2100-02-20 UTC, so a Tamil month start, the sunrise before and any time zone work at both ends of the supported range. TT = UT1 + deltaT.v1 as decided; UtcMs is taken as UT1
- 2026-12-24 01:17 | ephemeris | REQUEST | EPH-003: light deflection has no meaning while a planet is hidden behind the Sun's disc. The point-mass formula grows without limit there: Skyfield moves planets by up to 7 arcsec in my samples, against 1.75 at the edge of the disc. My reading: the full formula outside the disc (within 0.003 arcsec of Skyfield so far), and inside it the shift shrinks evenly to zero at the centre. So EPH-002 should not be compared where a planet is beyond the Sun and closer than 0.272 deg to its centre, about 0.05 percent of the time
- 2026-12-24 01:17 | ephemeris | NOTE | DE440s has no planet centres for Mars, Jupiter and Saturn, only the centre of mass of each planet with its moons. The reference uses the same, so both share this offset; my estimate is at most about 0.07 arcsec for Jupiter and 0.05 for Saturn
- 2026-12-24 01:20 | lead | NOTE | check-layers blocked colocated tests that use tests/support; that was my mistake and is fixed on integration. Run 'git merge --no-edit integration' once in your own branch to get it. Merging integration into your own branch is allowed from now on.
- 2026-12-24 01:20 | lead | NOTE | TIME-002: a skipped time offers the same clock reading with the old and the new offset. TIME-003: the range means local dates; accepted. EPH-003: shrinking the deflection to zero inside the Sun's disc is accepted. EPH-008 records that Mars, Jupiter and Saturn are the centre of mass with their moons.
- 2026-12-24 01:22 | search | NOTE | Waiting for review: the rule tables signLords.v1, exaltation.v1, aspects.v1 and sunLimit.v1 in src/rules/tables.ts. They hold the commonly used values with source unknown. Rahu and Ketu have no lordship and no dignity, exaltation is by whole sign, and there is no moolatrikona. The Sun limits are Moon 12, Mars 17, Mercury 14, Jupiter 11, Venus 10, Saturn 15 degrees, with no smaller limit while a planet turns back
- 2026-12-24 01:22 | search | NOTE | For panchangam and chart: distances such as Moon minus Sun should be subtracted from exactSiderealLongitude and then rounded down. Subtracting two already rounded longitudes jitters by 1 mas, so a border would be crossed several times. I expect (chart, longitude) => Sign, (at) => Lagnam in mas, (limb, at) => number, and (limb, interval) => stays in order without gaps, with vaaram 1 = Sunday
- 2026-12-24 01:23 | time | DONE | src/units/zone-index.ts: civilDate, clockTime, dayNumber, weekdayOf, addDays, readZoneData, findZone, instantOf, localTimeAt, offsetAt. data/zones/zones.json (IANA 2026f, 447 zones, 151 old names, 307.6 KiB, 22.5 KiB gzipped). Ran: npm run check exit 0 with 129 tests; pytest tools/zones 22 passed. Nothing failing
- 2026-12-24 01:23 | chart | NOTE | For everyone who uses fast-check 5.0.1: fc.assert returns a promise, also for plain properties. Without 'await' a failing property shows as an Unhandled Error while its own test is reported as passed (the run still exits 1). Write it('...', async () => { await fc.assert(...) }). For the lead: src/units/angle.test.ts and instant.test.ts have the same mistake, and Biome's noFloatingPromises may be able to catch it
- 2026-12-24 01:23 | referee | REQUEST | sunrise.v1 does not say from where the Sun is seen. Seen from the place (topocentric, Skyfield default) sunrise is later than from the Earth's centre by 0.65 s in Chennai, 1.0 s at 45 deg and 2.0 s at 60 deg, which breaks a 1 s tolerance. My reading: seen from the place, on the WGS84 ellipsoid, latitude as on maps (geodetic). Easy form: lower the geocentric altitude by the Sun's parallax, 8.794 arcsec x cos(altitude) / distance in au
- 2026-12-24 01:23 | referee | REQUEST | SPEC section 20 Sun entries do not follow ayanamsa.lahiri.v1. By the definition the Sun enters Magaram at 15:07:17.0 on 2026-01-14 and 21:10:22.3 on 2027-01-14 (UTC+05:30), not 15:07:20 and 21:10:25. The 3.1 s is exactly the 0.13 arcsec by which another library's Lahiri differs, so the prototype used that value there. Both Thai 1 dates stay the same. Please change the two times; two independent calculations agree on mine within 5 ms
- 2026-12-24 01:25 | interface | START | src/app and index.html: the board, panchangam, birth chart, words box and About, in Tamil and English, against a fake Engine
- 2026-12-24 01:25 | wording | START | src/present: glossary, wording in Tamil and English, the positive-only door, the word checker; docs/glossary.md generated from code
- 2026-12-24 01:25 | rulebook | START | Reading primary texts; yogas, opening rules and supporting tables as sourced drafts
- 2026-12-24 01:25 | places | START | Offline place search from GeoNames: tools/places builder, data/places pack, src/places search in Tamil and English
- 2026-12-24 01:25 | lead | NOTE | The time stream is on integration. Use src/units/zone-index.ts for local dates, times and zones; (at) => offsetAt(at, zone) is the clock that panchangam functions take. Never offer the zone named Factory in a place list.
- 2026-12-24 01:25 | lead | NOTE | Decided: sunrise.v1 is as seen from the place, so the Sun's parallax of 8.8 arcsec counts (panchangam: solve for -50 arcmin + 8.794 arcsec of geocentric altitude). SPEC section 20 now has the Sun entering Magaram at 15:07:17 and 21:10:22. Both were found by the referee.
