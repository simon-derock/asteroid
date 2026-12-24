# Golden values

Right answers, calculated without the engine. Compare the engine with these files; never change a value here to make a test pass.

The generator is [tools/reference](../../tools/reference). It uses Skyfield with NASA JPL DE440s and shares no code, table or formula with `src/`. The Lagnam, for example, is found by crossing the planes of the horizon and the ecliptic, not with an ascendant formula.

## Rebuild or check

`de440s.bsp` must be in a `.cache` folder at the root, or named by `ASTEROID_KERNEL`. It is 32 MB and is not in Git. Its MD5 must be `3917ee56769db332790c751e2168843d`, as [published by NASA](https://naif.jpl.nasa.gov/pub/naif/generic_kernels/spk/planets/aa_checksums.txt).

```sh
cd tools
python -m reference            # writes every file, about a minute
python -m reference --check    # compares them with a fresh calculation
python -m reference lagnam     # one file only
```

`pytest tools/reference` tests the calculation itself and rebuilds the quick files.

## Every file

| Field | Meaning |
| --- | --- |
| `describes` | One sentence |
| `generator`, `versions`, `kernel`, `seed` | What made the file. `kernel` is `null` where no planet is involved, and `seed` where nothing is random |
| `definitions` | The entries of SPEC.md section 2 that it follows |
| `units` | The unit of each column |
| `tolerance` | The largest fair difference for each column, in that column's unit. 0 means equal |
| `columns`, `rows` | The names, and one array for each case |

- Instants are UTC milliseconds since 1970, used as UT1.
- Angles are whole milliarcseconds (mas), rounded to the nearest. The engine rounds down, so allow 1 mas.
- `deltaT` is TT minus UT1 in milliseconds.
- Signs, houses, tithis and the rest count from 1.

## The files

| File | Cases | Columns and extra fields |
| --- | --- | --- |
| `positions.json` | 500 random instants, 1900 to 2099 | `sun` to `saturn` and `rahu`: sidereal longitude. Ketu is 180° from Rahu |
| `positions-stations.json` | 40 instants when a planet stands still | `body`, `longitude` |
| `positions-near-sun.json` | 78 instants near a conjunction with the Sun | `longitude`; `withoutSunDeflection`: the same if the Sun did not bend light; `separation` from the Sun's centre; `behindSun` |
| `orientation.json` | The first 100 instants of `positions.json` | The four fields of `EarthOrientation`. `nutationInLongitude` may be negative |
| `sunrise-chennai-2026.json` | Every day | `date`, `sunrise`, `sunset` |
| `sunrise-places.json` | 200 random dates and places, 60°S to 60°N | `midnight`: 00:00 local mean time. `sunrise` is the first after it and `sunset` the first after that sunrise. `polarRows`: 8 days with neither, for 24 hours from `midnight` |
| `limbs-2026.json` | Every change from 2026-01-01 to 2027-01-01, UTC+05:30 | `tithi`, `nakshatra`, `yoga` and `karana` each hold rows of `at`, `part`, `deltaT`. `part` is the one that begins |
| `tamil-dates-2026-2027.json` | Every day, Chennai | The Tamil day that begins at sunrise on `date`. `month` 1 is Chithirai. `sunEntries`: when the Sun enters each sign |
| `lagnam.json` | 500 random instants and places, 60°S to 60°N | `lagnam`: sidereal longitude |
| `houses.json` | The first 100 cases of `lagnam.json` | `lagnamSign`, then the whole-sign house of each body. No case is within 1″ of a border |
| `varga.json` | 300 random longitudes, and every border | `rows`: the sign in each chart. `parts`: for each chart all parts of the circle as `start`, `sign`. Test `start - 1` (sign of the part before, and the last part before the first), `start` and `start + 1` |
| `vimshottari.json` | 20 invented births | `moon`; `dasas`: nine, the first of which usually starts before birth; `running`: the four periods at some instants, some of them borders. `fullDasa`: every sookshmam of the first dasa of one case, counted from 0 |

In `positions-near-sun.json`, skip `longitude` where `behindSun` is true. The planet cannot be seen, and Skyfield's formula grows without limit there, while the engine shrinks the shift to zero (EPH-003). Check instead that the engine is within 1,800 mas of `withoutSunDeflection`.

## Time scales

The engine and this reference must agree on two steps:

1. **UTC to the Earth's rotation.** UTC is taken as UT1. Real UT1 has been up to 0.78 s away from UTC since 1972, which is worth 14″ of Lagnam in Chennai. Both sides ignore it, so it does not appear in a comparison.
2. **UT1 to TT.** `deltaT.v1`, from the tables of the US Naval Observatory and the IERS inside Skyfield. Leap seconds are not used.

| A different choice | Moves | By |
| --- | --- | --- |
| Leap seconds + 32.184 s instead of `deltaT.v1` | Moon | up to 0.43″ in 1972 to 2026, about 15″ by 2099 |
| Another model of ΔT after 2027 | Moon | about 2″ in 2050, for a model 3.7 s away |
| Skyfield's own ΔT before 1973, a different table | Moon | up to 0.7″ in 1899, 0.4″ around 1970 |
| ΔT wrong by 1 ms | Moon | 0.5 mas |
| TT used where the kernel wants TDB (1.7 ms at most) | Moon | 1 mas |
| IAU 2000B nutation instead of 2000A | nutation | 2.3 mas |
| Sun seen from the Earth's centre instead of the place | sunrise | 0.65 s in Chennai, 2 s at 60° |
| Geocentric latitude instead of the latitude on maps | Lagnam | 2′ in Chennai, 38′ at 60° |

If positions differ, first compare `deltaT`. A row whose ΔT differs by `d` ms may differ by `d` times the body's speed, and that is not an error in the ephemeris.

## Mean node

`rahu` is the IERS mean longitude of the Moon's ascending node, minus the ayanamsa. In arcseconds, with T in Julian centuries from J2000.0:

`450160.398036 − 6962890.5431 T + 7.4722 T² + 0.007702 T³ − 0.00005939 T⁴`

Another published formula stays within the tolerance for the longitude, but its sign changes come up to a minute earlier or later, because Rahu moves only 2.2 mas in a second.

## Why these tolerances

- **Longitudes, 100 mas.** EPH-002. For Rahu 200 mas, EPH-007, because two published formulas for the mean node already differ by 0.12″.
- **Ayanamsa, 2 mas.** It is a formula, so only rounding should remain.
- **Obliquity, nutation, sidereal time, 50 mas.** At 60° an error in sidereal time grows 4.4 times in the Lagnam and an error in obliquity 4.8 times. All three together then use half of the 1″ in CHART-001.
- **Sunrise and sunset, 300 ms.** Stricter than the 1 s in the spec. A Sun without parallax is only 0.65 s wrong in Chennai and would pass at 1 s.
- **Limbs, 1 s.** PAN-006. Positions good to 0.1″ give about 0.4 s.
- **Sun entries, 1 s.** The Sun needs 2.4 s to move 0.1″, so this asks for 0.04″, which is more than EPH-002 promises.
- **Vimshottari, 1 ms.** Exact fractions, rounded up to the first whole millisecond of the period.
