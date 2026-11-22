# advl-a: the advice card's text in de, es, fr, it, nl, pl, pt-BR (session 12, 2026-11-22)

Branch `coach-advl-a` (from `coach` at 4c036738), worktree `~/yames-coach-advl-a`. The TEXT share only:
headings in question form, the entries English has and these languages lack, the triage entry, the caveat.
No asks, guards, frames, prompt or switch. `ADVICE_LANGS` stays `["en"]`; no shipped test changed.
The sister leg advl-b does ja, ko, ru, tr, vi, zh-CN, zh-TW.

## Staging, not in place: why

The texts are in `src/coach/ask/advice/text/staging/<lng>.json` (id -> title, answer; plus `caveat`),
checked by `advice.staging.a.test.ts`. Not in the locale files, because:
- the eight entries a locale lacks (adv7's seven and the triage entry) cannot go in place without
  asks: `advice.locales.test.ts` demands two to twelve asks for every entry a locale has, and asks are
  the guards' leg (with fixtures), not this one;
- a title is a lookup term (`lookup.ts`, the entry's terms are its asks and its title), so writing
  titles into a locale file moves that language's lookup under its fixtures: a ranking change, not text;
- staging keeps every new word out of `dist/`: `advice.ts` loads `./text/*.json` (not recursive), and
  nothing imports `text/staging/`.

A staging file carries the locale's existing answers unchanged (the test holds them equal to
`text/<lng>.json`), so a later leg can move the titles, the new entries and the caveat into place in one go.

## How the text was made

Per language a sonnet translator (`/tmp/coach-advl-a/TRANSLATOR.md`), then a separate sonnet reader told it
is a native guitar and bass teacher, given the English and the translation only (`READER.md`); its
corrections (`/tmp/coach-advl-a/<lng>/corrections.json`) read by the orchestrating agent and applied by
`/tmp/coach-advl-a/assemble.mjs <lng>`, which writes the staging file. Tables:
`/tmp/coach-advl-a/<lng>/table.md` (translator) and `review.md` (reader: id, final heading, changed?).

## Per language

| lng | state | longest heading (chars) | corrections applied |
|---|---|---|---|
| de | translated, reading | 63 | - |
| es | translated, reading | 61 | - |
| fr | translated, reading | 61 | - |
| it | translated, reading | 63 | - |
| nl | owed | - | - |
| pl | owed | - | - |
| pt-BR | owed | - | - |

## What each language still owes before it could be switched on

Its asks (the search terms) for the eight new entries, the title moved into place with the lookup refit on
its own fixtures, its own guards and frames (symptom / caveat gate words), the relevance check's prompt in
that language with its own measurement, and two consecutive clean fresh question sets.
