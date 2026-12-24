# Rulebook

Yogas and good times as data (SPEC.md section 8). Every file is a draft until a named astrologer approves it, and drafts never reach users (RULE-005).

| Folder or file | Holds |
| --- | --- |
| `yogas/` | One rule per file. The letter at the end is the variant |
| `opening/` | Rules for opening a shop or business, with [what they are for](opening/README.md) |
| `tables/` | Sign lords, exaltation, friendship, aspects and other tables, each with its verse |
| [`unverified.md`](unverified.md) | Yogas that are not rules yet, and what is missing |
| [`review.ta.md`](review.ta.md) | One line per rule, in Tamil, for the astrologer to mark |
| `testing/` | A second, separate reading of the rule language that checks every file |

The texts, their editions and their copyright are in [docs/sources.md](../docs/sources.md).

## A rule file

Besides the fields in SPEC.md section 8, a file has:

- `source.link`: the scanned page that was read.
- `explanation`: what the arrangement is and what the text links it with, in our own words, in Tamil and English.
- `notes`: conditions in the verse that the rule cannot test, other texts that agree or differ, and questions for the astrologer. A rule can be approved only when its notes are settled.
- `effect`: `weakens` marks rules that only weigh others. They are never shown.

The first two examples were written by hand from the verse. The others sit exactly on a border: one on the first milliarcsecond where a condition holds, one on the first after it ends.

## Checking

```sh
npx vitest run rulebook
```

## Reviewing a rule

1. Open the link and read the verse.
2. Compare it with `when` and `variant`.
3. Answer the questions in `notes`.
4. Approve it, change it, or ask for another variant.

An astrologer can do all of this on paper with [`review.ta.md`](review.ta.md).
