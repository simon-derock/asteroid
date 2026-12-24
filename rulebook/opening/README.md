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
| The owner's nakshatra | `tara-balam.a`, `tara-balam.b` | Kalaprakasika 33.1-16, Pachai Segaram page 116 |
| The owner's birth sign | `chandra-balam.a`, `chandra-balam.b` | Pachai Segaram page 139, Muhurta Chintamani 4.1-5 |
| Used to lower a time in the list | `trade-lagnam.a`, `vishti.a`, `nitya-yoga.a`, `tara-left-out.a`, `chandrashtamam.a`, `kari-days.a` | Pachai Segaram, Brihat Samhita, Kalaprakasika |
| Parts of the day to leave out | `rahu-kalam.a`, `yamagandam.a`, `gulikai.a`, `ardhapraharam.a`, `kalan.a` | Kalaprakasika 33.62-65 and page 176 |

The last two rows are for the engine only. They have the effect `weakens`, so they never reach users, and the times are never listed (POS-008).

A proposal for the first version, for the astrologer to change: `shop-day.a` and `new-work-day.a` must hold, the parts of the day are cut out, and everything else only orders the list (SOLVE-007).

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
- **Rahu Kalam.** It is on the almanac page. In Kalaprakasika it is only in a footnote by the translator, and it was not found in the verses that were read. Pachai Segaram, page 121, names it among what every muhurtham rejects.
- **Gulikai.** The almanac page lists it among times to avoid. The verse agrees, but the English part of the same book names buying and selling as suitable for it.
- **Ardhapraharam and Kalan.** The verses exclude them. The almanac page does not show them.
- **Lagnam.** A [present-day guide to shop openings](https://astrobix.com/astrosight/1389-auspicious-muhurat-to-start-a-new-business-shop-opening-dates-and-rules.html) uses the nakshatras of Muhurta Chintamani but prefers fixed signs, Kumbam included, which the verse rules out.
- **Added checks.** Both pages use the star count and the Moon's place from the owner's birth star or sign.

## Where the two star counts disagree

Both leave out the 1st, 3rd, 5th and 7th nakshatra from the owner's. After the first nine they part:

| Counted from the owner's nakshatra | Kalaprakasika 33.1-16 | Pachai Segaram, page 116 |
| --- | --- | --- |
| 10th, 19th | left out | left out |
| 12th, 14th, 16th | one quarter left out | left out |
| 21st, 23rd, 25th | good | left out |
| 22nd, 27th | left out | good |

Pachai Segaram leaves its stars out for a few hours only, and Kalaprakasika a quarter of some. Neither limit can be tested, so `tara-balam.a` says nothing about the 12th, 14th and 16th.

## What the user has to give

- `tara-balam` needs the owner's nakshatra, which MUH-001 asks for.
- `chandra-balam` and `chandrashtamam` need the birth sign. One nakshatra can lie in two signs, so the pada or the sign itself is needed too.

## Not tested yet

- The first hours of six yogas and of the counted stars, and quarters of a nakshatra.
- The exceptions to Chandrashtamam on page 191 of Kalaprakasika's English part.
- The last days of each month and of the year, and the days around an eclipse, on page 18 of Pachai Segaram.
- The parts of the night that Kalaprakasika lists on page 176.
