# Asteroid

Asteroid finds the date and time when a planetary arrangement of your choice occurs, and explains why that time fits. It is based on the Tamil panchangam (Thirukkanitham) and the South Indian chart, in Tamil and English.

- **Free, with no account.** Everything is calculated in your browser, on a phone or a desktop.
- **Private.** Birth details never leave your device. After loading, the app contacts no other host.
- **Offline.** After one visit it works without a connection.
- **Positive only.** It shows the strengths that are really there. It does not list negative findings and it never promises a result.

## What exists today

Asteroid is in development. There is no release and no public site yet.

| Part | State |
| --- | --- |
| Planet positions from 1900 to 2099, from NASA JPL DE440 | Works, compared with a separate calculation |
| Time zones, sunrise, Tamil day, tithi, nakshatra, yoga, karana, Tamil date | Works, compared with a separate calculation |
| Lagnam, 16 divisional charts, dasa periods | Works, compared with a separate calculation |
| Houses with their lords, aspects and Sarvashtakavarga points | Works. The points were compared with a separate count |
| Board and search over D1, D9 and D10 | Works, compared with a slow search that checks every step |
| Finding a town, in Tamil or English | Works offline. Few small places have a recorded Tamil name |
| Questions in words, in Tamil or English | Works for planets, signs, houses, towns and dates, with a fixed grammar |
| What a chart shares with a well-known person | Works |
| Two to five fixed times side by side, such as the free hours of a hall | Works |
| Working offline, and contacting no other host | Works, tested in Chrome only |
| Yogas and the rules for opening a business | Drafts. None is shown until an astrologer has approved it |

[SPEC.md](SPEC.md) lists everything the first release must do.

## Run it

You need [Node.js](https://nodejs.org) 22.18, the version in `.nvmrc`.

```sh
npm ci
npm run dev
```

`npm run build` writes the finished site to `dist/`. It is plain files, so any static host can serve it, from any path.

## Check it

```sh
npm run check
```

This checks format, types, documents, licences and private data, and runs all tests. It takes a minute or two and needs no connection. The other checks need more time or more tools:

| Command | What it does | Needs |
| --- | --- | --- |
| `npm run check:site` | Builds the site, measures its size and tests it in a browser. The interface's own tests use a second build with invented answers | Google Chrome |
| `npm run check:python` | Checks the tools that build the data, and the separate calculation | [uv](https://docs.astral.sh/uv/) and [one file from NASA](tests/golden/README.md#rebuild-or-check) |
| `npm run mutation` | Puts mistakes into changed code to see whether a test notices | |
| `npm run docs:web` | Looks for dead links to other sites | A connection |
| `npm run check:all` | Everything above except the links to other sites | All of the above |

GitHub runs the same commands on every pull request.

## Use the calculation on its own

At 05:00 in Chennai on 24 December 2026 the calendar says Thursday. The Sun has not risen, so the Tamil day is still Wednesday:

```ts run
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { loadSky } from "./src/ephemeris/index.ts";
import { daysAt } from "./src/panchangam/index.ts";
import { utcMs } from "./src/units/instant.ts";
import { place } from "./src/units/place.ts";

const loaded = await loadSky(
  JSON.parse(readFileSync("data/ephemeris/manifest.json", "utf8")),
  readFileSync("data/ephemeris/planets.bin"),
  async (bytes) => createHash("sha256").update(bytes).digest("hex"),
);
assert(loaded.ok);

const chennai = place(13.0827, 80.2707);
const indianTime = () => 5.5 * 3_600_000;
const at = utcMs(Date.parse("2026-12-24T05:00+05:30"));
const days = daysAt(loaded.sky, chennai, indianTime, at);

// 1 is Sunday.
assert.equal(days.calendarWeekday, 5);
assert(days.tamil.kind === "day" && days.tamil.vaaram === 4);
```

## Documents

| File | What it holds |
| --- | --- |
| [SPEC.md](SPEC.md) | What the app must do, with every definition and limit |
| [ENGINEERING.md](ENGINEERING.md) | How it is built, tested and released |
| [tests/golden/README.md](tests/golden/README.md) | The values that the calculation is compared with |

## Data and credits

| Source | Used for | Terms |
| --- | --- | --- |
| [NASA JPL DE440](https://ssd.jpl.nasa.gov/planets/eph_export.html) | Planet positions | [Free to use](https://naif.jpl.nasa.gov/naif/rules.html) |
| [IANA time zone database](https://www.iana.org/time-zones) | Local time | Public domain |
| [GeoNames](https://www.geonames.org) | Places, selected and shortened | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| [Wikidata](https://www.wikidata.org) | Well-known people, and Tamil names of places | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| [Anek Tamil](https://github.com/EkType/Anek) | Font | [SIL Open Font License 1.1](src/app/fonts/OFL.txt) |

Each folder in `data/` has a `manifest.json` with the exact origin, version, licence and hash.

## Licence

[Apache License 2.0](LICENSE) for the code and the rule texts. The data keeps the terms of its source.
