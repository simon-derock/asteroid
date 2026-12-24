# Opening a shop or business

Draft rules for MUH-001, each with its verse. An astrologer has approved none of them (OPEN-4).

## What each rule is for

| Part | Rules | Text |
| --- | --- | --- |
| A day for a new shop | `shop-day.a` | Muhurta Chintamani 2.17, the only verse found that names a new shop |
| Planets for a new shop | `shop-planets.a`, `any-work.a` | Muhurta Chintamani 2.17, Brihat Samhita 98.18 |
| A day for buying and selling | `trade-day.a` | Kalaprakasika 21.27-29, South Indian |
| A day for any new work | `new-work-day.a` | Kalaprakasika 33.15-19 |
| Single signs for trade | `trade-star.a`, `trade-star.b`, `trade-karana.a`, `trade-weekday.a`, `good-lagnam.a` | Brihat Samhita, Pachai Segaram |
| Used to lower a time in the list | `trade-lagnam.a`, `vishti.a`, `nitya-yoga.a` | Pachai Segaram, Brihat Samhita, Kalaprakasika |

A proposal for the first version, for the astrologer to change: `shop-day.a` and `new-work-day.a` must hold, the excluded times below are cut out, and everything else only orders the list (SOLVE-007).

## Where the texts disagree

| | Muhurta Chintamani 2.17 | Kalaprakasika 21.27-29 | Kalaprakasika 33.15-19 | Pachai Segaram |
| --- | --- | --- | --- | --- |
| Nakshatra | 11 | 17 | 17, but not the same ones | 6 |
| Tithi | not the 4th, 9th, 14th | also not the 6th, 8th, 12th | also not the 1st, 6th, 8th, 12th, 15th and the last five of the waning half; the five before those are middling | not said for trade |
| Weekday | not Tuesday | not said | not Sunday, Tuesday, Saturday | not said for trade |
| Lagnam | not Kumbam | Rishabam, Mithunam, Simmam, Thulam, Viruchigam | not said | not Kadagam |

Only Rohini, Punarpusam, Hastham and Sadayam are in both South Indian lists for trade. Of these, Rohini and Hastham are also in Muhurta Chintamani.

## What present-day almanacs do differently

Two pages were read on 2026-12-24. This is a first look, not a survey, and no printed Tamil almanac was compared.

- **Eighths of the real day.** [Drik Panchang's Tamil page](https://www.drikpanchang.com/tamil/tamil-day-panchangam.html?date=29/08/2026) divides the time from sunrise to sunset into 8 parts. Kalaprakasika prints clock times for a day from 6 to 6. The engine should use the real day (PAN-010).
- **Rahu Kalam.** It is on the almanac page. In Kalaprakasika it is only in a footnote by the translator, and it was not found in the verses that were read.
- **Gulikai.** The almanac page lists it among times to avoid. The verse agrees, but the English part of the same book names buying and selling as suitable for it.
- **Ardhapraharam and Kalan.** The verses exclude them. The almanac page does not show them.
- **Lagnam.** A [present-day guide to shop openings](https://astrobix.com/astrosight/1389-auspicious-muhurat-to-start-a-new-business-shop-opening-dates-and-rules.html) uses the nakshatras of Muhurta Chintamani but prefers fixed signs, Kumbam included, which the verse rules out.
- **Added checks.** Both pages use the star count and the Moon's place from the owner's birth star or sign.

## Parts that are still tables

SPEC.md section 8 now has conditions for these, but no rule uses them yet: the evaluator has to read them first. Until then they are tables in `rulebook/tables/`. Times to avoid are for the engine only and are never listed for users (POS-008).

| Needed for | Table | Condition |
| --- | --- | --- |
| The owner's nakshatra | `star-count.json` | `{ kind: "starCount"; oneOf: number[] }`, counted from the owner's nakshatra to the Moon's, 1 to 27 |
| Chandrashtamam | note in `star-count.json` | `inHouse` counted from `birthMoon`, the owner's birth sign |
| Rahu Kalam, Yamagandam, Gulikai | `day-parts.json` | `{ kind: "dayPart"; oneOf: number[] }`, the eighth of the daytime, 1 to 8. With the weekday it covers all five |
| Kari days | `kari-days.json` | `{ kind: "tamilDate"; month: number; days: number[] }` |

MUH-001 asks for the owner's nakshatra. One nakshatra can lie in two signs, so Chandrashtamam also needs the pada or the birth sign.
