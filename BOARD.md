# Board

The one shared board. Rules are in [ENGINEERING.md](ENGINEERING.md), section 14. The lead edits the tables. Everyone else only adds lines at the end of the log.

## Streams

| Stream | Owns | Requirements | Status |
|---|---|---|---|
| `time` | `src/units/civil*`, `src/units/zone*`, `data/zones/`, `tools/zones/` | TIME-001 to TIME-004 | Working |
| `ephemeris` | `src/ephemeris/` except `sky.ts`, `data/ephemeris/`, `tools/ephemeris/` | EPH-001 to EPH-007, BUD-001, BUD-005 | Working |
| `panchangam` | `src/panchangam/` | PAN-001 to PAN-008, PAN-010, TIME-005, TIME-006 | Working |
| `chart` | `src/chart/` | CHART-001, CHART-003 to CHART-005, VARGA-001, VARGA-003 | Working |
| `search` | `src/rules/`, `src/solver/` | RULE-001 to RULE-007, SOLVE-001 to SOLVE-008, BOARD-002 to BOARD-007 logic | Working |
| `referee` | `tools/reference/`, `tests/golden/` | Independent values for every stream above | Working |

Branch: `agent/<stream>`. Worktree: `.worktrees/<stream>`.

## Fixed interfaces

Only the lead changes these: `src/units/angle.ts`, `src/units/instant.ts`, `src/units/place.ts`, `src/ephemeris/sky.ts`, `tests/support/synthetic-sky.ts`, `tools/*.mjs`, all configuration files, `SPEC.md`, `ENGINEERING.md`.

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
