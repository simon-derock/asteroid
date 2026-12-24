# Yogas without a rule yet

A yoga becomes a rule only after its defining verse has been read and the condition language can say what the verse says (RULE-003, RULE-006). These are not there yet, and each line says what is missing. Verse numbers here mean that the passage was read. Where no passage was read, no definition is given.

## Defining passage not read

| Yoga | What is missing |
| --- | --- |
| Saraswati | A usable edition of Phaladeepika or another old text that defines it. It was not found in Jataka Parijata 7.59-163 |
| Pushkala | As above |
| Gajakesari in Brihat Parashara Hora Shastra | SPEC.md names this text in its example. No dated edition free of copyright was found, so the rule uses Jataka Parijata 7.116 |
| Vasumathi and Budhaditya, by name | The arrangements are in Brihat Jataka 13.9 and 14.1, but not the names. A verse that gives the name is still needed |
| Chandra Mangala in any house, or by opposition | Only the form with both planets in the 7th was found, in Sadhagalankaram 274 |
| Mahapurusha yogas counted from the Moon | No verse found. Saravali, 1928, has a chapter on them that has not been read |
| Adhi, stricter form | Brihat Jataka's translator reports that Saravali adds conditions. Saravali itself has not been read for it |

## Read, but the condition language cannot say it

"Strong" means a full measure of strength, which comes in version 2 (STR-001).

| Yoga | Verse | What the verse needs |
| --- | --- | --- |
| Lakshmi | Jataka Parijata 7.152 | A strong lord of the Lagnam |
| Kahala, first form | Jataka Parijata 7.130 | The lords of the 9th and 4th in angles from each other; a strong lord of the Lagnam |
| Parvata, second form | Jataka Parijata 7.128 | The lords of the Lagnam and the 12th in angles from each other, seen by a friend |
| Parvata, further forms | Sadhagalankaram 303, 344 | The lord of the sign where the lord of the Lagnam stands |
| Sankha | Jataka Parijata 7.138 | The lords of the 5th and 6th in angles from each other; a strong lord of the Lagnam |
| Bheri | Jataka Parijata 7.140 | A strong lord of the 10th or 9th |
| Mridanga | Jataka Parijata 7.142 | The lord of a sign in D9; strength |
| Sarada | Jataka Parijata 7.144 | Houses counted from Mercury; a very strong Sun |
| Parijata | Jataka Parijata 7.156 | The lord of the lord of a sign, also in D9 |
| Harihara Brahma | Jataka Parijata 7.162 | Houses counted from the lord of a house |
| Raja Yoga by lords of angles and trines | Jataka Chandrika 13, 14, 16 | It could be written out as up to 42 pairs of planets, but nobody could review that. Stanza 13 also asks that no other lord joins them |
| Dhana Yoga | Sundarasekaram, page 56 | The lords of the 1st, 2nd, 4th and 11th in angles with benefics |
| Raja Yoga of many strong planets | Brihat Jataka 11.13 | Three or five strong planets in their own, exaltation or moolatrikona signs |

## Read, but the meaning is not clear enough

| Yoga | Verse | The doubt |
| --- | --- | --- |
| Neecha Bhanga Raja | Sadhagalankaram 294 | Must both the lord of the debilitation sign and the lord of the exaltation sign be in an angle from the Moon, or is one enough? |
| Mahapurusha, Tamil form | Sadhagalankaram 296 | The poem seems to speak of a planet in a house it rules, but the word that names the house could not be read with certainty |
| Srinatha | Jataka Parijata 7.143 | Is it the lord of the 7th that is exalted in the 10th, or the lord of the 10th? The Gujarati translation takes the second |
| Kusuma | Jataka Parijata 7.154 | Which planet is meant to be with the Moon in a trine? The translation differs from the verse |

## Read and expressible, left for later

Khadga (Jataka Parijata 7.150), Subha (7.125), Malika (7.132-135) and Kurma (7.148). They are less known. Khadga needs only the lords of houses, so it becomes short once the addition below exists.

## The smallest addition that helps most

Let a condition name the lord of a house wherever it names a planet:

```ts
type Planet = Body | { lordOf: House };
```

`{ kind: "together", bodies: [{ lordOf: 9 }, { lordOf: 10 }] }` then says in one line what `dharma-karmadhipati.c` says in 21 conditions. It would shorten eight rules, and open up Khadga, the Dhana Yoga above and Raja Yoga by lords of angles and trines. A second step, letting `inHouse` count `from` any planet, opens Kahala, Parvata and Sankha apart from strength.
