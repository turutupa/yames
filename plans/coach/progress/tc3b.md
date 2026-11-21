# tc3b — the independent reader's must-fix findings for tc3

Branch `coach-tc3` (same worktree as tc3), tools `/tmp/coach-tc3/tc3b/`. Work list `/tmp/coach-orch/tc3-review.md`.
English edits applied with `/tmp/coach-tc3/apply.mjs en <file>` (sets by key, refuses a file that does not round-trip).

| finding | keys | fix |
|---|---|---|
| H1 bass timed against "the kick" | bass.accuracy_drop.correction.1, dragging_trend.correction.0, personal_best_streak.encouragement.0, new_band_locked.encouragement.0, recovery_confirmed.encouragement.1, check_in.neutral.1, ramp_complete.neutral.0, recovery.encouragement.2 (8) | the click, as the review gave them (`en-h1.json`) |
| H2 a stroke direction / one beat credited with timing (the trend is one mean over all hits) | electric-guitar.rushing_trend.correction.0, electric-guitar.dragging_trend.correction.0, acoustic-guitar.rushing_trend.neutral.0, drums.dragging_trend.correction.4 (4) | review's lines; "Put each pick" -> "Put each note" (a pick is also the plectrum); acoustic "Let it wait" -> "Let them wait for it" (the subject is now plural) (`en-h2.json`) |
| M1 "since my last tip" (check_in fires 5 min after the last SPOKEN event; written and segment tips do not reset it, and the first may come with no tip before it) | generic.check_in.neutral.5, .correction.4, .correction.5 (3) | "Five-plus minutes in." rather than the review's "Five minutes in.": the second check-in comes ten or more minutes in, and the timer only guarantees five or more; correction.4 "Long stretch of playing." (`en-m1.json`) |
| M6 + the idioms: a body instruction, or an English idiom a translator turns into one ("lean into / back / forward", "sit back / deeper / further back / in it", "the seat", "eyes closed", "stay flat" (also reads as pitch), "lay it back" (the "it" read as the click), "settle into the next click") | 41 keys, `en-m6.json` (generic 14, drums 6, electric 4, acoustic 3, bass 5, piano 7, defaultMode 2) | "aim a little earlier / later on the next beat", "place each note a little later in the beat", "stay with it", "stay at this tempo", "wait a hair longer for it", "long clean run" |

## Status
- [x] H1 English
- [x] H2 English
- [x] M1 English
- [x] M6 / idioms English
- [ ] fourteen locales re-translated for the 56 changed keys, second-read; de / es / fr translation-only fixes (`extra-keys.txt`)
- [ ] lint
- [ ] gates
