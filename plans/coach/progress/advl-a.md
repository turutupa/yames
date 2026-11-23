# advl-a: the advice card's text in de, es, fr, it, nl, pl, pt-BR (session 12, 2026-11-22)

Branch `coach-advl-a` (from `coach` at 4c036738), worktree `~/yames-coach-advl-a`. The TEXT share only:
headings in question form, the entries English has and these languages lack, the triage entry, the caveat.
No asks, guards, frames, prompt or switch. `ADVICE_LANGS` stays `["en"]`; no shipped test changed.
The sister leg advl-b does ja, ko, ru, tr, vi, zh-CN, zh-TW.

## Staging, not in place: why

The texts are in `src/coach/ask/advice/text/staging/<lng>.json`, in advl-b's shape: `caveat`,
`caveatShared` (the clause the caveat and the triage entry's instrument sentence share word for word),
and per id the `title`, with an `answer` only for the eight ids the locale lacked (the others keep
`text/<lng>.json`'s answer). Checked by `advice.staging.a.test.ts` (headings: a question word of the
language, at most 64 characters, no player in person, no tuning, distinct; new answers within ninety
words, the triage entry's within a hundred and sixty; the caveat one sentence opening with the
language's "if" and holding `SHARED[lng]`, as the triage answer does; no English left).
Not in the locale files, because:
- the eight entries a locale lacks (adv7's seven and the triage entry) cannot go in place without
  asks: `advice.locales.test.ts` demands two to twelve asks for every entry a locale has, and asks are
  the guards' leg (with fixtures), not this one;
- a title is a lookup term (`lookup.ts`, the entry's terms are its asks and its title), so writing
  titles into a locale file moves that language's lookup under its fixtures: a ranking change, not text;
- staging keeps every new word out of `dist/`: `advice.ts` loads `./text/*.json` (not recursive), and
  nothing imports `text/staging/`.

A later leg moves the titles, the new entries (with their asks) and the caveat into place in one go.

## How the text was made

Per language a sonnet translator (`/tmp/coach-advl-a/TRANSLATOR.md`), then a separate sonnet reader told it
is a native guitar and bass teacher, given the English and the translation only (`READER.md`); its
corrections (`/tmp/coach-advl-a/<lng>/corrections.json`) read by the orchestrating agent and applied by
`/tmp/coach-advl-a/assemble.mjs <lng>`, which writes the staging file. Tables:
`/tmp/coach-advl-a/<lng>/table.md` (translator) and `review.md` (reader: id, final heading, changed?).

## Per language

| lng | state | longest heading (chars) | corrections applied |
|---|---|---|---|
| de | done, c27de161 | 63 (the triage entry) | 4 of 4: two calques in new answers, "weite Griffe" (chord shapes) for reach |
| es | done, cdb108aa | 61 (the triage entry) | 6 of 6: four calqued headings, a clipped phrase, an added gloss |
| fr | done, 29396c2a | 61 (chords.strumAndChange) | 3 of 3: phrasing; "de haut en bas" for up and down a scale |
| it | done, 04db7404 | 63 (the triage entry) | 9 of 9: five calqued headings ("Cosa fa" -> "A cosa serve"), four phrasings |
| nl | done, 6473d81b | 59 (the triage entry) | 8 of 8: four stiff headings ("men", "gebend", "gepickt"), "gegrepen" -> "ingedrukt" in caveat and triage alike, a calque |
| pl | done, d75c76dc | 58 (mind.talent) | 9 of 9: the strumming hand named as the older answers name it, a calque, word order, a fragment, a comma splice, the triage entry's picking-hand clause |
| pt-BR | done, ef00f222 | 57 (the triage entry) | 4 of 4: "por mais que se pressione" contradicted "only a very hard press clears it" (caveat, shared and triage fixed together); "mais baixas" read as pitch |

Every reader judged all 84 headings against their answers; no reader flagged an older answer as untrue
or diverging from the English. Calls left as the readers left them, for a native's ear later: nl's
headings are mostly passive ("Hoe ... wordt geoefend"), consistent and impersonal but stiff; it keeps
"Cos'è il pocket e come suonare attorno al beat" (es's reader replaced the same "around the beat" calque);
"repair shop" is de Werkstatt, es taller de reparación, fr atelier de réparation, it liutaio, nl
reparatiewerkplaats, pl serwis, pt-BR luthier.

## Gates (DGX queue)

- tsc: `coach-advl-a-tsc` (a794d58c) and `coach-advl-a-tsc2` (head) exit 0.
- Named vitest: `coach-advl-a-named`: the staging test, `advice.data`, `advice.locales`,
  `i18n.songs-wave`, `i18n.coverage`, `i18n.locales`: 6 files, 231 passed.
- Full vitest: `coach-advl-a-vitest`: 550 of 551 files, 54184 passed, 19 skipped; the one failure is
  the known `TabStage.render.test.tsx`, which cannot load through the `node_modules` link.
- Build: `coach-advl-a-build` exit 0. `npm run check:dist-advice` reports nothing to check while
  `ADVICE_OFFERED` is true, so `dist/` was grepped by hand: each language's caveat clause and two
  staged headings appear nowhere; the English caveat (the control) is in `dist/assets/en-*.js`.

## What each language still owes before it could be switched on

Its asks (the search terms) for the eight new entries, the title moved into place with the lookup refit on
its own fixtures, its own guards and frames (symptom / caveat gate words), the relevance check's prompt in
that language with its own measurement, and two consecutive clean fresh question sets.
