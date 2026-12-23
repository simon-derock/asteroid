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
- OPEN-5: project licence.
- OPEN-6: holiday list terms. PAN-009 waits for this.

## Log

Format: `- date time | stream | START, NOTE, BLOCKED, REQUEST or DONE | text`

